import * as React from "react";

import type { IRmaActor } from "../domain/RmaCommands";
import { RmaDomainError } from "../domain/RmaErrors";
import type { RmaOutcome } from "../domain/RmaTypes";
import type { IRmaPrepareCreateResult, RmaCaseService } from "../services/RmaCaseService";
import type { IRmaBackfillCommand, RmaWorkflowService } from "../services/RmaWorkflowService";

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
  readonly service: Pick<RmaCaseService, "prepareCreate" | "create">;
  readonly workflow?: Pick<RmaWorkflowService, "backfill">;
  readonly canCorrect?: boolean;
  readonly onSuccess?: (rmaCaseId: number) => void;
  readonly now?: () => Date;
  readonly createOperationKey?: () => string;
}

export type RmaCreateLoadState = "idle" | "loading" | "ready" | "error" | "submitting" | "success";

const errorMessages: Readonly<Record<string, string>> = {
  RMA_PERMISSION_DENIED: "Bạn không có quyền thực hiện thao tác RMA.",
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
  const operationKeyRef = React.useRef("");
  const initializedRef = React.useRef(false);
  const requestRef = React.useRef(0);

  const load = React.useCallback(async (): Promise<void> => {
    const requestId = ++requestRef.current;
    setState("loading");
    setError(undefined);
    try {
      const result = await options.service.prepareCreate(options.ticketId, options.actor);
      if (requestId !== requestRef.current) return;
      setPrepared(result);
      setDraft((current) => ({
        ...current,
        oldDeviceId: current.oldDeviceId || result.defaults.oldDeviceId,
        ownerId: current.ownerId || result.defaults.ownerId,
        vendorId: current.vendorId || result.defaults.vendorId,
      }));
      setState("ready");
    } catch (caught) {
      if (requestId !== requestRef.current) return;
      setError(toMessage(caught));
      setState("error");
    }
  }, [options.actor, options.service, options.ticketId]);

  React.useEffect(() => {
    if (!options.isOpen) {
      initializedRef.current = false;
      requestRef.current += 1;
      setState("idle");
      return;
    }
    if (initializedRef.current) return;
    initializedRef.current = true;
    operationKeyRef.current = (options.createOperationKey || operationKey)();
    setDraft(initialDraft(now().toISOString().slice(0, 10)));
    setFieldErrors({});
    setError(undefined);
    setSuccessId(undefined);
    void load();
  }, [load, now, options.createOperationKey, options.isOpen]);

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
  }, [prepared]);

  const validate = React.useCallback((): Readonly<Record<string, string>> => {
    const errors: Record<string, string> = {};
    if (!draft.oldDeviceId) errors.oldDeviceId = "Chọn thiết bị cũ.";
    if (!draft.ownerId) errors.ownerId = "Chọn người phụ trách.";
    if (!draft.vendorId) errors.vendorId = "Chọn hãng bảo hành.";
    if (!draft.rmaCreatedAt) errors.rmaCreatedAt = "Nhập ngày tạo RMA.";
    else if (draft.rmaCreatedAt > now().toISOString().slice(0, 10)) errors.rmaCreatedAt = "Ngày tạo RMA không được ở tương lai.";
    const rank = backfillRank(draft.targetStatus);
    if (rank > 0) {
      if (!options.canCorrect || !options.workflow) errors.targetStatus = "Không có quyền hoặc dịch vụ nhập bù RMA.";
      if (draft.backfillReason.trim().length < 5) errors.backfillReason = "Lý do nhập bù cần ít nhất 5 ký tự.";
      if (!draft.vendorSrNumber.trim() && !draft.vendorRmaNumber.trim()) {
        errors.vendorSrNumber = "Cần mã SR hoặc mã RMA hãng để nhập bù qua bước gửi hãng.";
      }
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
  }, [draft, now, options.canCorrect]);

  const submit = React.useCallback(async (): Promise<number | undefined> => {
    if (state === "submitting" || prepared?.eligible !== true) return undefined;
    const errors = validate();
    if (Object.keys(errors).length) return undefined;
    setState("submitting");
    setError(undefined);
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
  }, [draft, options.actor, options.onSuccess, options.service, options.ticketId, options.workflow, prepared, state, validate]);

  const selectedDevice = prepared?.devices.find((device) => device.id === draft.oldDeviceId);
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
    isDirty: Boolean(
      draft.vendorSrNumber || draft.vendorRmaNumber || draft.notes || draft.backfillReason
      || draft.targetStatus !== "Draft" || draft.submittedToVendorAt || draft.vendorProcessingAt
      || draft.goodDeviceReceivedAt || draft.newSerialCandidate || draft.customerInstalledAt
      || draft.defectiveDeviceReceivedAt || draft.defectiveDeviceReturnedAt
      || draft.outcomeType !== "Pending"
      || draft.oldDeviceId !== prepared?.defaults.oldDeviceId
      || draft.ownerId !== prepared?.defaults.ownerId
      || draft.vendorId !== prepared?.defaults.vendorId,
    ),
    isSubmitting: state === "submitting",
    operationKey: operationKeyRef.current,
    canBackfill: options.canCorrect === true && Boolean(options.workflow),
    setField,
    selectDevice,
    submit,
    retry: load,
  };
};

const toMessage = (caught: unknown): string => {
  if (caught instanceof RmaDomainError) return errorMessages[caught.code] || caught.message;
  return caught instanceof Error ? caught.message : "Không thể xử lý RMA.";
};
