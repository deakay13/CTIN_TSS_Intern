import * as React from "react";
import { formatSupportDataAccessMessage, isSupportDataAccessError } from "@features/supportCore";

import type { IRmaActor } from "../domain/RmaCommands";
import {
  RMA_BULK_CREATE_LIMIT,
  type IRmaBulkCreateResult,
  type RmaBulkCreateItemResult,
} from "../domain/RmaCommands";
import { RmaDomainError } from "../domain/RmaErrors";
import type { RmaOutcome } from "../domain/RmaTypes";
import type { IRmaPrepareCreateResult, RmaCaseService } from "../services/RmaCaseService";
import type { RmaBulkCreateService } from "../services/RmaBulkCreateService";
import type { IRmaBackfillCommand, RmaWorkflowService } from "../services/RmaWorkflowService";
import { rmaPerformanceInfo } from "../services/rmaDiagnostics";

export interface IRmaCreateDraft {
  readonly oldDeviceId?: number;
  readonly ownerId?: number;
  readonly vendorId?: number;
  readonly rmaCreatedAt: string;
  readonly outcomeType: RmaOutcome;
  readonly vendorSrNumber: string;
  readonly vendorRmaNumber: string;
  readonly notes: string;
  readonly targetStatus: IRmaBackfillCommand["targetStatus"];
  readonly backfillReason: string;
  readonly submittedToVendorAt: string;
  readonly vendorProcessingAt: string;
  readonly goodDeviceReceivedAt: string;
  readonly newSerialCandidate: string;
  readonly customerInstalledAt: string;
  readonly defectiveDeviceReceivedAt: string;
  readonly defectiveDeviceReturnedAt: string;
}

export interface IRmaCreateVMOptions {
  readonly isOpen: boolean;
  readonly ticketId: number;
  readonly actor: IRmaActor;
  readonly service: Pick<RmaCaseService, "prepareCreate" | "searchCreateDevices" | "create">;
  readonly bulkService?: Pick<RmaBulkCreateService, "createMany">;
  readonly workflow?: Pick<RmaWorkflowService, "backfill">;
  readonly canCorrect?: boolean;
  readonly onSuccess?: (rmaCaseId: number) => void;
  readonly now?: () => Date;
  readonly createOperationKey?: () => string;
}

export type RmaCreateLoadState = "idle" | "loading" | "ready" | "error" | "submitting" | "success";
export type RmaProjectDevicesLoadState = "idle" | "loading" | "ready" | "error";
export type RmaCreateMode = "single" | "multiple";
export type RmaCreateResultState = "none" | "success" | "partial-success" | "failed";
export interface IRmaBulkItemDraft {
  readonly vendorSrNumber: string;
  readonly vendorRmaNumber: string;
}

const errorMessages: Readonly<Record<string, string>> = {
  RMA_PERMISSION_DENIED: "Bạn không có quyền thực hiện thao tác RMA.",
  RMA_TICKET_TYPE_NOT_SUPPORTED: "Phiếu này không hỗ trợ tạo RMA. Chỉ phiếu loại Sự cố (Incident) mới được tạo RMA.",
  RMA_TICKET_TERMINAL: "Ticket đã kết thúc nên không thể tạo RMA.",
  RMA_TICKET_NOT_IN_PROGRESS: "Ticket chưa bắt đầu xử lý nên chưa thể tạo RMA.",
  RMA_TICKET_SCOPE_INCOMPLETE: "Ticket chưa đủ thông tin Khách hàng/Dự án.",
  RMA_ACTIVE_CASE_EXISTS: "Thiết bị đã có hồ sơ RMA đang hoạt động.",
  RMA_DEVICE_PROJECT_MISMATCH: "Thiết bị không thuộc đúng dự án của Ticket.",
  RMA_CONCURRENT_UPDATE: "Dữ liệu vừa được người khác cập nhật. Vui lòng thử lại.",
  RMA_OPERATION_FAILED: "Không thể lưu hồ sơ RMA. Vui lòng thử lại.",
};

const operationKey = (): string => {
  const cryptoApi = typeof crypto !== "undefined" ? crypto : undefined;
  if (cryptoApi && "randomUUID" in cryptoApi) return `open-${cryptoApi.randomUUID()}`;
  return `open-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

const logRmaEligibility = (details: Readonly<Record<string, string | number | boolean | undefined>>): void => {
  rmaPerformanceInfo("RMA_CREATE_ELIGIBILITY", details);
};

const initialDraft = (date: string): IRmaCreateDraft => ({
  rmaCreatedAt: date,
  outcomeType: "Pending",
  vendorSrNumber: "",
  vendorRmaNumber: "",
  notes: "",
  targetStatus: "Draft",
  backfillReason: "",
  submittedToVendorAt: "",
  vendorProcessingAt: "",
  goodDeviceReceivedAt: "",
  newSerialCandidate: "",
  customerInstalledAt: "",
  defectiveDeviceReceivedAt: "",
  defectiveDeviceReturnedAt: "",
});

const backfillRank = (status: IRmaBackfillCommand["targetStatus"]): number => ({
  Draft: 0,
  SubmittedToVendor: 1,
  VendorProcessing: 2,
  GoodDeviceReceived: 3,
  InstalledAndVerified: 4,
  DefectiveDeviceReceived: 5,
  Closed: 6,
})[status];

export const useRmaCreateVM = (options: IRmaCreateVMOptions) => {
  const now = React.useCallback(() => options.now ? options.now() : new Date(), [options.now]);
  const [state, setState] = React.useState<RmaCreateLoadState>("idle");
  const [prepared, setPrepared] = React.useState<IRmaPrepareCreateResult>();
  const [draft, setDraft] = React.useState<IRmaCreateDraft>(() => initialDraft(now().toISOString().slice(0, 10)));
  const [fieldErrors, setFieldErrors] = React.useState<Readonly<Record<string, string>>>({});
  const [error, setError] = React.useState<string>();
  const [successId, setSuccessId] = React.useState<number>();
  const [mode, setModeState] = React.useState<RmaCreateMode>("single");
  const [selectedDeviceIds, setSelectedDeviceIds] = React.useState<number[]>([]);
  const [bulkItemDrafts, setBulkItemDrafts] = React.useState<Readonly<Record<number, IRmaBulkItemDraft>>>({});
  const [deviceSearch, setDeviceSearch] = React.useState("");
  const [discardSelectionConfirmation, setDiscardSelectionConfirmation] = React.useState(false);
  const [confirmation, setConfirmation] = React.useState<{ mode: RmaCreateMode; caseCount: number; ticketCode: string; serials: readonly string[] }>();
  const [progress, setProgress] = React.useState<{ completed: number; total: number }>();
  const [bulkResults, setBulkResults] = React.useState<readonly RmaBulkCreateItemResult[]>([]);
  const [projectDevicesState, setProjectDevicesState] = React.useState<RmaProjectDevicesLoadState>("idle");
  const [projectDevicesError, setProjectDevicesError] = React.useState<string>();
  const selectedDeviceIdsRef = React.useRef<readonly number[]>([]);
  const operationKeysRef = React.useRef<Map<number, string>>(new Map());
  const operationKeyRef = React.useRef("");
  const initializedRef = React.useRef(false);
  const requestRef = React.useRef(0);
  const projectDevicesRequestRef = React.useRef(0);
  selectedDeviceIdsRef.current = selectedDeviceIds;

  const load = React.useCallback(async (): Promise<void> => {
    const requestId = ++requestRef.current;
    const correlationId = `${operationKeyRef.current || `ticket-${options.ticketId}`}:load-${requestId}`;
    const startedAt = Date.now();
    rmaPerformanceInfo("RMA_CREATE_PANEL_LOAD_STARTED", {
      correlationId,
      ticketId: options.ticketId,
      requestId,
    });
    setState("loading");
    setError(undefined);
    try {
      const result = await options.service.prepareCreate(options.ticketId, options.actor, "ticket");
      if (requestId !== requestRef.current) return;
      logRmaEligibility({
        ticketId: options.ticketId,
        permissionGranted: result.disabledReason !== "RMA_PERMISSION_DENIED",
        status: result.eligible ? "eligible" : "blocked",
        eligible: result.eligible,
        disabledReason: result.disabledReason,
        eligibleDeviceCount: result.devices?.length || 0,
      });
      rmaPerformanceInfo("RMA_CREATE_PANEL_LOAD_COMPLETED", {
        correlationId,
        ticketId: options.ticketId,
        requestId,
        durationMs: Date.now() - startedAt,
        eligible: result.eligible,
        eligibleDeviceCount: result.devices?.length || 0,
        deviceOptionCount: result.deviceOptions?.length || 0,
        ownerCount: result.owners?.length || 0,
        vendorCount: result.vendors?.length || 0,
        existingTicketRmaCount: result.existingTicketRmas?.length || 0,
      });
      setPrepared(result);
      const defaultDeviceIds = result.defaults.oldDeviceId ? [result.defaults.oldDeviceId] : [];
      setSelectedDeviceIds(defaultDeviceIds);
      defaultDeviceIds.forEach((deviceId) => operationKeysRef.current.set(
        deviceId,
        operationKeysRef.current.get(deviceId) || (options.createOperationKey || operationKey)(),
      ));
      setDraft((current) => ({
        ...current,
        oldDeviceId: current.oldDeviceId || result.defaults.oldDeviceId,
        ownerId: current.ownerId || result.defaults.ownerId,
        vendorId: current.vendorId || result.defaults.vendorId,
      }));
      setState("ready");
    } catch (caught) {
      if (requestId !== requestRef.current) return;
      logRmaEligibility({
        ticketId: options.ticketId,
        permissionGranted: true,
        status: "error",
        eligible: false,
        disabledReason: "RMA_OPERATION_FAILED",
        eligibleDeviceCount: 0,
        errorType: caught instanceof Error ? caught.name : typeof caught,
      });
      rmaPerformanceInfo("RMA_CREATE_PANEL_LOAD_FAILED", {
        correlationId,
        ticketId: options.ticketId,
        requestId,
        durationMs: Date.now() - startedAt,
        errorType: caught instanceof Error ? caught.name : typeof caught,
        errorCode: caught instanceof RmaDomainError ? caught.code : "RMA_OPERATION_FAILED",
      });
      setError(toMessage(caught));
      setState("error");
    }
  }, [options.actor, options.service, options.ticketId]);

  React.useEffect(() => {
    if (!options.isOpen) {
      initializedRef.current = false;
      requestRef.current += 1;
      projectDevicesRequestRef.current += 1;
      setState("idle");
      setProjectDevicesState("idle");
      setProjectDevicesError(undefined);
      return;
    }
    if (initializedRef.current) return;
    initializedRef.current = true;
    operationKeyRef.current = (options.createOperationKey || operationKey)();
    setDraft(initialDraft(now().toISOString().slice(0, 10)));
    setFieldErrors({});
    setError(undefined);
    setSuccessId(undefined);
    setModeState("single");
    setSelectedDeviceIds([]);
    setBulkItemDrafts({});
    setDeviceSearch("");
    setDiscardSelectionConfirmation(false);
    setConfirmation(undefined);
    setProgress(undefined);
    setBulkResults([]);
    setProjectDevicesState("idle");
    setProjectDevicesError(undefined);
    operationKeysRef.current = new Map();
    void load();
  }, [load, now, options.createOperationKey, options.isOpen]);

  const searchProjectDevices = React.useCallback(async (keyword: string): Promise<void> => {
    const requestId = ++projectDevicesRequestRef.current;
    setProjectDevicesState("loading");
    setProjectDevicesError(undefined);
    const correlationId = `${operationKeyRef.current || `ticket-${options.ticketId}`}:device-search-${requestId}`;
    const startedAt = Date.now();
    rmaPerformanceInfo("RMA_CREATE_DEVICE_SEARCH_STARTED", {
      correlationId,
      ticketId: options.ticketId,
      requestId,
      keywordLength: keyword.length,
    });
    try {
      const result = await options.service.searchCreateDevices(options.ticketId, options.actor, keyword, 20);
      if (requestId !== projectDevicesRequestRef.current) return;
      setPrepared((current) => {
        if (!current) return current;
        const preserved = current.deviceOptions.filter((option) =>
          option.isTicketDevice || selectedDeviceIdsRef.current.indexOf(option.device.id) >= 0,
        );
        const optionsById = new Map(preserved.map((option) => [option.device.id, option]));
        result.forEach((option) => optionsById.set(option.device.id, option));
        const deviceOptions = Array.from(optionsById.values());
        const devices = deviceOptions.filter((option) => option.eligible).map((option) => option.device);
        return {
          ...current,
          eligible: devices.length > 0,
          disabledReason: devices.length > 0 ? undefined : current.disabledReason,
          devices,
          deviceOptions,
        };
      });
      setProjectDevicesState("ready");
      rmaPerformanceInfo("RMA_CREATE_DEVICE_SEARCH_COMPLETED", {
        correlationId,
        ticketId: options.ticketId,
        requestId,
        durationMs: Date.now() - startedAt,
        eligibleDeviceCount: result.filter((option) => option.eligible).length,
        deviceOptionCount: result.length,
      });
    } catch (caught) {
      if (requestId !== projectDevicesRequestRef.current) return;
      setProjectDevicesError(toMessage(caught));
      setProjectDevicesState("error");
      rmaPerformanceInfo("RMA_CREATE_DEVICE_SEARCH_FAILED", {
        correlationId,
        ticketId: options.ticketId,
        requestId,
        durationMs: Date.now() - startedAt,
        errorType: caught instanceof Error ? caught.name : typeof caught,
        errorCode: caught instanceof RmaDomainError ? caught.code : "RMA_OPERATION_FAILED",
      });
    }
  }, [options.actor, options.service, options.ticketId]);

  React.useEffect(() => {
    const keyword = deviceSearch.trim();
    if (!options.isOpen || keyword.length < 2) {
      projectDevicesRequestRef.current += 1;
      setProjectDevicesState("idle");
      setProjectDevicesError(undefined);
      return;
    }
    projectDevicesRequestRef.current += 1;
    setProjectDevicesState("idle");
    setProjectDevicesError(undefined);
    const timer = setTimeout(() => { void searchProjectDevices(keyword); }, 300);
    return () => clearTimeout(timer);
  }, [deviceSearch, options.isOpen, searchProjectDevices]);

  const setField = React.useCallback(<K extends keyof IRmaCreateDraft>(field: K, value: IRmaCreateDraft[K]): void => {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current }; delete next[field]; return next;
    });
  }, []);

  const selectDevice = React.useCallback((deviceId?: number): void => {
    const device = prepared?.devices.find((candidate) => candidate.id === deviceId);
    setDraft((current) => ({ ...current, oldDeviceId: deviceId, vendorId: device?.vendorId || current.vendorId }));
    setSelectedDeviceIds(deviceId ? [deviceId] : []);
    if (deviceId && !operationKeysRef.current.has(deviceId)) {
      operationKeysRef.current.set(deviceId, (options.createOperationKey || operationKey)());
    }
  }, [options.createOperationKey, prepared]);

  const setMode = React.useCallback((nextMode: RmaCreateMode): void => {
    if (nextMode === "single" && mode === "multiple" && selectedDeviceIds.length > 1) {
      setDiscardSelectionConfirmation(true);
      return;
    }
    setModeState(nextMode);
    setConfirmation(undefined);
    if (nextMode === "single") {
      const retainedId = selectedDeviceIds[0];
      setSelectedDeviceIds(retainedId ? [retainedId] : []);
      selectDevice(retainedId);
    }
  }, [mode, selectDevice, selectedDeviceIds]);

  const confirmDiscardSelections = React.useCallback((): void => {
    const retainedId = selectedDeviceIds[0];
    setDiscardSelectionConfirmation(false);
    setModeState("single");
    setSelectedDeviceIds(retainedId ? [retainedId] : []);
    selectDevice(retainedId);
  }, [selectDevice, selectedDeviceIds]);

  const toggleDevice = React.useCallback((deviceId: number): void => {
    const option = prepared?.deviceOptions.find((item) => item.device.id === deviceId);
    if (!option?.eligible) return;
    setSelectedDeviceIds((current) => {
      if (current.indexOf(deviceId) >= 0) return current.filter((id) => id !== deviceId);
      if (current.length >= RMA_BULK_CREATE_LIMIT) {
        setFieldErrors((errors) => ({ ...errors, selectedDeviceIds: `Chỉ được chọn tối đa ${RMA_BULK_CREATE_LIMIT} thiết bị.` }));
        return current;
      }
      if (!operationKeysRef.current.has(deviceId)) {
        operationKeysRef.current.set(deviceId, (options.createOperationKey || operationKey)());
      }
      return [...current, deviceId];
    });
  }, [options.createOperationKey, prepared]);

  const setBulkItemField = React.useCallback((
    deviceId: number,
    field: keyof IRmaBulkItemDraft,
    value: string,
  ): void => {
    setBulkItemDrafts((current) => ({
      ...current,
      [deviceId]: {
        vendorSrNumber: current[deviceId]?.vendorSrNumber || "",
        vendorRmaNumber: current[deviceId]?.vendorRmaNumber || "",
        [field]: value,
      },
    }));
  }, []);

  const filteredDeviceOptions = React.useMemo(() => {
    const keyword = deviceSearch.trim().toLocaleLowerCase("vi-VN");
    if (keyword.length < 2) return [];
    return (prepared?.deviceOptions || []).filter((item) => {
      if (!item.eligible) return false;
      const device = item.device;
      return [device.code, device.serialNumber, device.name || ""]
        .some((value) => value.toLocaleLowerCase("vi-VN").indexOf(keyword) >= 0);
    });
  }, [deviceSearch, prepared]);

  const validate = React.useCallback((): Readonly<Record<string, string>> => {
    const errors: Record<string, string> = {};
    if (mode === "single" && !draft.oldDeviceId) errors.oldDeviceId = "Chọn thiết bị cũ.";
    if (!draft.ownerId) errors.ownerId = "Chọn người phụ trách.";
    if (mode === "single" && !draft.vendorId) errors.vendorId = "Chọn hãng bảo hành.";
    if (mode === "single" && !draft.vendorRmaNumber.trim()) errors.vendorRmaNumber = "Nhập mã RMA hãng.";
    if (mode === "single" && !draft.vendorSrNumber.trim()) errors.vendorSrNumber = "Nhập mã SR hãng.";
    if (!draft.rmaCreatedAt) errors.rmaCreatedAt = "Nhập ngày tạo RMA.";
    else if (draft.rmaCreatedAt > now().toISOString().slice(0, 10)) errors.rmaCreatedAt = "Ngày tạo RMA không được ở tương lai.";
    const rank = mode === "single" ? backfillRank(draft.targetStatus) : 0;
    if (rank > 0) {
      if (!options.canCorrect || !options.workflow) errors.targetStatus = "Không có quyền hoặc dịch vụ nhập bù RMA.";
      if (draft.backfillReason.trim().length < 5) errors.backfillReason = "Lý do nhập bù cần ít nhất 5 ký tự.";
      if (rank >= 1 && !draft.submittedToVendorAt) errors.submittedToVendorAt = "Nhập ngày gửi hãng.";
      if (rank >= 2 && !draft.vendorProcessingAt) errors.vendorProcessingAt = "Nhập ngày hãng bắt đầu xử lý.";
      if (rank >= 3 && !draft.goodDeviceReceivedAt) errors.goodDeviceReceivedAt = "Nhập ngày nhận thiết bị tốt.";
      if (rank >= 3 && draft.outcomeType === "Pending") errors.outcomeType = "Chọn kết quả sửa chữa hoặc thay thế.";
      if (draft.outcomeType === "Repair" && rank > 3 && draft.targetStatus !== "Closed") {
        errors.targetStatus = "Repair chỉ có thể nhập bù đến nhận thiết bị hoặc hoàn tất.";
      }
      if (draft.outcomeType === "Replacement" && rank >= 3 && !draft.newSerialCandidate.trim()) {
        errors.newSerialCandidate = "Nhập serial thiết bị mới.";
      }
      if (rank >= 4 && !draft.customerInstalledAt) errors.customerInstalledAt = "Nhập ngày lắp đặt/xác minh.";
      if (rank >= 5 && draft.outcomeType === "Replacement" && !draft.defectiveDeviceReceivedAt) {
        errors.defectiveDeviceReceivedAt = "Nhập ngày nhận thiết bị lỗi.";
      }
      if (rank >= 6 && draft.outcomeType === "Replacement" && !draft.defectiveDeviceReturnedAt) {
        errors.defectiveDeviceReturnedAt = "Nhập ngày trả thiết bị lỗi.";
      }
      const chronology = [
        draft.rmaCreatedAt,
        draft.submittedToVendorAt,
        draft.vendorProcessingAt,
        draft.goodDeviceReceivedAt,
        draft.customerInstalledAt,
        draft.defectiveDeviceReceivedAt,
        draft.defectiveDeviceReturnedAt,
      ].filter(Boolean);
      chronology.forEach((value, index) => {
        if (value > now().toISOString().slice(0, 10)) errors.backfillDates = "Ngày nhập bù không được ở tương lai.";
        if (index > 0 && value < chronology[index - 1]) errors.backfillDates = "Các ngày nhập bù phải theo đúng thứ tự.";
      });
    }
    setFieldErrors(errors);
    return errors;
  }, [draft, mode, now, options.canCorrect, options.workflow]);

  const executeSingle = React.useCallback(async (): Promise<number | undefined> => {
    if (state === "submitting") return undefined;
    setState("submitting");
    setError(undefined);
    setConfirmation(undefined);
    try {
      let created = await options.service.create({
        actor: options.actor,
        ticketId: options.ticketId,
        oldDeviceId: draft.oldDeviceId as number,
        ownerId: draft.ownerId as number,
        vendorId: draft.vendorId as number,
        rmaCreatedAt: draft.rmaCreatedAt,
        outcomeType: draft.outcomeType,
        openOperationKey: operationKeyRef.current,
        vendorSrNumber: draft.vendorSrNumber.trim() || undefined,
        vendorRmaNumber: draft.vendorRmaNumber.trim() || undefined,
        newSerialCandidate: draft.newSerialCandidate.trim() || undefined,
        notes: draft.notes.trim() || undefined,
      });
      if (draft.targetStatus !== "Draft") {
        if (!options.workflow) throw new Error("Dịch vụ nhập bù RMA chưa sẵn sàng.");
        created = await options.workflow.backfill({
          actor: options.actor,
          rmaCaseId: created.id,
          expectedVersion: created.version,
          operationKey: operationKeyRef.current,
          reason: draft.backfillReason.trim(),
          targetStatus: draft.targetStatus,
          outcomeType: draft.outcomeType === "Pending" ? undefined : draft.outcomeType,
          submittedToVendorAt: draft.submittedToVendorAt || undefined,
          vendorProcessingAt: draft.vendorProcessingAt || undefined,
          goodDeviceReceivedAt: draft.goodDeviceReceivedAt || undefined,
          newSerialCandidate: draft.newSerialCandidate.trim() || undefined,
          customerInstalledAt: draft.customerInstalledAt || undefined,
          defectiveDeviceReceivedAt: draft.defectiveDeviceReceivedAt || undefined,
          defectiveDeviceReturnedAt: draft.defectiveDeviceReturnedAt || undefined,
        });
      }
      setSuccessId(created.id);
      setState("success");
      options.onSuccess?.(created.id);
      return created.id;
    } catch (caught) {
      setError(toMessage(caught));
      setState("ready");
      return undefined;
    }
  }, [draft, options.actor, options.onSuccess, options.service, options.ticketId, options.workflow, state]);

  const submit = React.useCallback(async (): Promise<number | undefined> => {
    if (state === "submitting" || prepared?.eligible !== true) return undefined;
    const errors = validate();
    if (mode === "multiple" && selectedDeviceIds.length === 0) {
      setFieldErrors((current) => ({ ...current, selectedDeviceIds: "Chọn ít nhất một thiết bị." }));
      return undefined;
    }
    if (Object.keys(errors).length) return undefined;
    if (mode === "multiple") {
      const selected = (prepared?.deviceOptions || []).filter((item) => selectedDeviceIds.indexOf(item.device.id) >= 0);
      setConfirmation({
        mode: "multiple",
        caseCount: selected.length,
        ticketCode: prepared?.source?.ticketCode || String(options.ticketId),
        serials: selected.map((item) => item.device.serialNumber),
      });
      return undefined;
    }
    if (draft.oldDeviceId !== prepared?.ticketDeviceId) {
      setConfirmation({
        mode: "single",
        caseCount: 1,
        ticketCode: prepared?.source?.ticketCode || String(options.ticketId),
        serials: [selectedDeviceIds.length ? (prepared?.deviceOptions.find((item) => item.device.id === draft.oldDeviceId)?.device.serialNumber || "") : ""],
      });
      return undefined;
    }
    return executeSingle();
  }, [draft.oldDeviceId, executeSingle, mode, options.ticketId, prepared, selectedDeviceIds.length, state, validate]);

  const executeBulk = React.useCallback(async (deviceIds: readonly number[]): Promise<void> => {
    if (!options.bulkService || state === "submitting") return;
    const selected = (prepared?.deviceOptions || []).filter((item) => deviceIds.indexOf(item.device.id) >= 0 && item.eligible);
    setState("submitting");
    setError(undefined);
    setConfirmation(undefined);
    setProgress({ completed: 0, total: selected.length });
    try {
      const result: IRmaBulkCreateResult = await options.bulkService.createMany({
        actor: options.actor,
        ticketId: options.ticketId,
        ownerId: draft.ownerId as number,
        rmaCreatedAt: draft.rmaCreatedAt,
        outcomeType: draft.outcomeType,
        notes: draft.notes.trim() || undefined,
        items: selected.map((item) => ({
          oldDeviceId: item.device.id,
          vendorId: item.device.vendorId as number,
          openOperationKey: operationKeysRef.current.get(item.device.id) as string,
          vendorSrNumber: bulkItemDrafts[item.device.id]?.vendorSrNumber.trim() || undefined,
          vendorRmaNumber: bulkItemDrafts[item.device.id]?.vendorRmaNumber.trim() || undefined,
        })),
      }, (value) => setProgress({ completed: value.completed, total: value.total }));
      setBulkResults((current) => {
        const attempted = new Set(result.items.map((item) => item.deviceId));
        return [...current.filter((item) => !attempted.has(item.deviceId)), ...result.items];
      });
      setState("success");
    } catch (caught) {
      setError(toMessage(caught));
      setState("ready");
    }
  }, [bulkItemDrafts, draft, options.actor, options.bulkService, options.ticketId, prepared, state]);

  const confirmSubmit = React.useCallback(async (): Promise<void> => {
    if (confirmation?.mode === "single") {
      await executeSingle();
      return;
    }
    await executeBulk(selectedDeviceIds);
  }, [confirmation, executeBulk, executeSingle, selectedDeviceIds]);

  const retryFailed = React.useCallback(async (): Promise<void> => {
    await executeBulk(bulkResults.filter((item) => item.kind === "failed").map((item) => item.deviceId));
  }, [bulkResults, executeBulk]);

  const selectedDevice = prepared?.devices.find((device) => device.id === draft.oldDeviceId);
  const failedCount = bulkResults.filter((item) => item.kind === "failed").length;
  const successfulCount = bulkResults.length - failedCount;
  const resultState: RmaCreateResultState = bulkResults.length === 0
    ? "none"
    : failedCount === 0
      ? "success"
      : successfulCount === 0 ? "failed" : "partial-success";
  return {
    state,
    prepared,
    draft,
    selectedDevice,
    disabledReason: prepared?.eligible === false ? prepared.disabledReason : undefined,
    fieldErrors,
    validationSummary: Object.values(fieldErrors),
    error,
    successId,
    mode,
    selectedDeviceIds,
    bulkItemDrafts,
    deviceSearch,
    filteredDeviceOptions,
    confirmation,
    discardSelectionConfirmation,
    progress,
    bulkResults,
    resultState,
    projectDevicesState,
    projectDevicesError,
    isDirty: Boolean(
      draft.vendorSrNumber || draft.vendorRmaNumber || draft.notes || draft.backfillReason
      || draft.targetStatus !== "Draft" || draft.submittedToVendorAt || draft.vendorProcessingAt
      || draft.goodDeviceReceivedAt || draft.newSerialCandidate || draft.customerInstalledAt
      || draft.defectiveDeviceReceivedAt || draft.defectiveDeviceReturnedAt
      || draft.outcomeType !== "Pending"
      || Object.values(bulkItemDrafts).some((item) => item.vendorSrNumber || item.vendorRmaNumber)
      || draft.oldDeviceId !== prepared?.defaults.oldDeviceId
      || draft.ownerId !== prepared?.defaults.ownerId
      || draft.vendorId !== prepared?.defaults.vendorId,
    ),
    isSubmitting: state === "submitting",
    operationKey: operationKeyRef.current,
    canBackfill: options.canCorrect === true && Boolean(options.workflow),
    setField,
    selectDevice,
    setMode,
    toggleDevice,
    setBulkItemField,
    setDeviceSearch,
    cancelConfirmation: () => setConfirmation(undefined),
    cancelDiscardSelections: () => setDiscardSelectionConfirmation(false),
    confirmDiscardSelections,
    confirmSubmit,
    retryFailed,
    submit,
    retry: load,
  };
};

const toMessage = (caught: unknown): string => {
  if (isSupportDataAccessError(caught)) return formatSupportDataAccessMessage("RMA");
  if (caught instanceof RmaDomainError) return errorMessages[caught.code] || caught.message;
  return caught instanceof Error ? caught.message : "Không thể xử lý RMA.";
};
