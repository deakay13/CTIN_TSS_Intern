import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";
import { toTicketSerialLookupMessage } from "./ticketSerialLookupMessage";
import { deriveTicketRoutingPresentation } from "./ticketRoutingRecommendationPresentation";
import { formatTicketTypeDisplay, isInvalidTicketSerial, ticketTypeAllowsMissingSerial, type TicketSeverity } from "@features/supportCore";
import type { ITicketCustomerOption, ITicketDeviceOption, ITicketScopeError, ITicketScopeProjectOption } from "../components/TicketForm/TicketScopeFields";
import type { ITicketPriorityOption, ITicketSeverityOption, ITicketTypeOption } from "../components/TicketForm/TicketClassificationFields";
import type { IAttachmentItem } from "../components/TicketForm/TicketAttachmentField";
import type { ITicketSystemResolutionValues } from "../components/TicketForm/TicketSystemResolutionCard";
import type { ITicketConfirmSummary } from "../components/TicketForm/TicketConfirmDialog";
import { validateTicketForm, type TicketFormErrors, type TicketFormField } from "../components/TicketForm/TicketFormValidation";
import type { ITicketChannelOption, ITicketRoutingContext, ITicketRoutingRecommendation } from "../contracts/ITicketDependencyGateways";
import { buildTicketRoutingContext, resolveTicketRoutingRegion } from "../services/policies/TicketRoutingContextPolicy";
import type { ITicketCommandErrorContext, TicketScopeResolutionState, TicketScopeStatus } from "../contracts/ITicketContracts";
import type { ITicketSerialResolution } from "../adapters/TicketUiAdapters";

const effectiveScopeState = (values: Pick<ITicketFormValues, "scopeResolutionState" | "scopeStatus">): TicketScopeResolutionState | undefined => {
  if (values.scopeResolutionState) return values.scopeResolutionState;
  if (values.scopeStatus === "InScope") return "Matched";
  return values.scopeStatus;
};

const legacyScopeStatus = (state: TicketScopeResolutionState | undefined): TicketScopeStatus | undefined =>
  state === "Matched" ? "InScope" : state === "NeedsReview" || state === "OutOfScope" ? state : undefined;

export interface ITicketFormValues {
  summary: string;
  description?: string;
  requesterName?: string;
  requesterEmail: string;
  source: string;
  channelId?: number;
  ticketType?: string;
  customerId?: number;
  projectId?: number;
  supportProjectId?: number;
  deviceId?: number;
  serial: string;
  severityId?: number;
  /** Transitional compatibility; never pass legacy Severity as a create payload field. */
  severity?: TicketSeverity;
  priority?: string;
  isOverride?: boolean;
  overrideReason?: string;
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
  attachments?: readonly IAttachmentItem[];
  assignedTeamId?: number;
  primaryAssigneeId?: string;
  collaboratorIds?: readonly string[];
  routingRegion?: string;
  assigneeRegion?: string;
  routingProjectKey?: string;
  routingDomainKey?: string;
  routingSpecializationKey?: string;
  routingTechnologyKey?: string;
  assignmentReady?: boolean;
}

export interface IUseTicketFormVMOptions {
  initialValues: ITicketFormValues;
  supportCustomers?: readonly ITicketCustomerOption[];
  supportProjects?: readonly ITicketScopeProjectOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  channelOptions?: readonly ITicketChannelOption[];
  preferredSeverityId?: number;
  severityConfigurationMessage?: string;
  isLoadingSeverityCoverage?: boolean;
  resolveSlaConfiguration?(projectId: number, severityId: number): Promise<{
    severityLevel?: string;
    policyCode?: string;
    policyRevisionLabel?: string;
    state?: string;
    responseMinutes?: number;
    resolutionMinutes?: number;
    responseDueAt?: Date;
    resolutionDueAt?: Date;
  }>;
  resolveOutOfScopeSla?(): Promise<{
    severityLevel?: string;
    policyCode?: string;
    policyRevisionLabel?: string;
    state?: string;
    responseMinutes?: number;
    resolutionMinutes?: number;
    responseDueAt?: Date;
    resolutionDueAt?: Date;
    severityId?: number;
  }>;
  resolveRoutingRecommendation?(context: ITicketRoutingContext): Promise<ITicketRoutingRecommendation>;
  resolveSerial?(serialNumber: string): Promise<ITicketSerialResolution | undefined>;
  onSerialResolved?(resolution: ITicketSerialResolution | undefined): void;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
  onCancel?(): void;
  requireAssignment?: boolean;
}

export const useTicketFormVM = ({
  initialValues,
  supportCustomers = [],
  supportProjects = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions = [],
  channelOptions = [],
  preferredSeverityId,
  severityConfigurationMessage,
  isLoadingSeverityCoverage = false,
  resolveSlaConfiguration,
  resolveOutOfScopeSla,
  resolveRoutingRecommendation,
  resolveSerial,
  onSerialResolved,
  onSubmit,
  onCancel,
  requireAssignment = false,
}: IUseTicketFormVMOptions) => {
  const [values, setValues] = React.useState<ITicketFormValues>(() => ({
    ...initialValues,
    description: initialValues.description || "",
    requesterName: initialValues.requesterName || "",
    serial: initialValues.serial || "",
    ticketType: initialValues.ticketType || "",
    supportProjectId: initialValues.supportProjectId ?? initialValues.projectId,
    projectId: initialValues.projectId ?? initialValues.supportProjectId,
    attachments: initialValues.attachments || [],
    scopeResolutionState: initialValues.scopeResolutionState || (initialValues.scopeStatus === "InScope" ? "Matched" : initialValues.scopeStatus),
  }));

  React.useEffect(() => {
    if (channelOptions.length === 0) return;
    setValues((current) => {
      if (current.channelId && channelOptions.some((option) => option.id === current.channelId)) return current;
      const selected = channelOptions.find((option) => option.code === current.source)
        || channelOptions.find((option) => option.code === "Email");
      if (!selected) return current;
      return { ...current, channelId: selected.id, source: selected.code };
    });
  }, [channelOptions]);

  const [errors, setErrors] = React.useState<TicketFormErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const submitLockRef = React.useRef(false);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | undefined>();
  const [submitScopeError, setSubmitScopeError] = React.useState<ITicketScopeError | undefined>();
  const [createdTicketCode, setCreatedTicketCode] = React.useState<string | undefined>();
  const [slaResolution, setSlaResolution] = React.useState<{
    severityLevel?: string;
    policyCode?: string;
    policyRevisionLabel?: string;
    state?: string;
    responseMinutes?: number;
    resolutionMinutes?: number;
    responseDueAt?: Date;
    resolutionDueAt?: Date;
  } | undefined>();
  const [isResolvingSla, setIsResolvingSla] = React.useState(false);
  const [slaResolutionError, setSlaResolutionError] = React.useState<string | undefined>();
  const [routingRecommendation, setRoutingRecommendation] = React.useState<ITicketRoutingRecommendation | undefined>();
  const [isResolvingRouting, setIsResolvingRouting] = React.useState(false);
  const [routingError, setRoutingError] = React.useState<string | undefined>();
  const [routingReloadToken, setRoutingReloadToken] = React.useState(0);
  const routingRequestRef = React.useRef(0);
  const serialLookupRequestRef = React.useRef(0);
  const suggestedRequesterEmailRef = React.useRef<string | undefined>();
  const initialSerialRef = React.useRef((initialValues.serial || "").trim());
  const [serialLookupStatus, setSerialLookupStatus] = React.useState<"idle" | "checking" | "found" | "notFound" | "error">("idle");
  const [serialLookupMessage, setSerialLookupMessage] = React.useState<string | undefined>();
  const [serialProjectIds, setSerialProjectIds] = React.useState<readonly number[]>([]);

  React.useEffect(() => () => {
    serialLookupRequestRef.current += 1;
  }, []);

  React.useEffect(() => {
    if (severityConfigurationMessage) {
      setValues((current) => current.severityId === undefined
        ? current
        : { ...current, severityId: undefined });
      return;
    }
    if (preferredSeverityId === undefined) return;
    setValues((current) => current.severityId === preferredSeverityId
      ? current
      : { ...current, severityId: preferredSeverityId });
    setErrors((current) => {
      if (!current.severityId) return current;
      const next = { ...current };
      delete next.severityId;
      return next;
    });
  }, [preferredSeverityId, severityConfigurationMessage, values.severityId]);

  const selectedProjectId = values.supportProjectId ?? values.projectId;
  const currentScopeState = effectiveScopeState(values);
  React.useEffect(() => {
    let disposed = false;
    setSlaResolution(undefined);
    setSlaResolutionError(undefined);
    setIsResolvingSla(false);
    if (currentScopeState === "OutOfScope") {
      if (!resolveOutOfScopeSla) {
        setSlaResolutionError("Chưa cấu hình tra cứu SLA Ngoài phạm vi.");
        return () => { disposed = true; };
      }
      setIsResolvingSla(true);
      void resolveOutOfScopeSla()
        .then((resolved) => {
          if (resolved.state !== "NotConfigured" && !resolved.policyCode) {
            throw new Error("SLA Ngoài phạm vi không trả về cấu hình đã phát hành hợp lệ.");
          }
          if (!disposed) {
            setSlaResolution(resolved);
            if (resolved.severityId !== undefined) {
              setValues((current) => current.severityId === resolved.severityId ? current : { ...current, severityId: resolved.severityId });
            }
          }
        })
        .catch((error) => {
          if (!disposed) setSlaResolutionError(toTicketUserMessage(error, "Không thể xác định SLA Ngoài phạm vi."));
        })
        .finally(() => {
          if (!disposed) setIsResolvingSla(false);
        });
      return () => { disposed = true; };
    }
    if (isLoadingSeverityCoverage || severityConfigurationMessage) return () => { disposed = true; };
    if (!selectedProjectId || !values.severityId) return () => { disposed = true; };
    if (!resolveSlaConfiguration) {
      setSlaResolutionError("Kết nối cấu hình SLA chưa được thiết lập để tạo phiếu yêu cầu.");
      return () => { disposed = true; };
    }
    setIsResolvingSla(true);
    void resolveSlaConfiguration(selectedProjectId, values.severityId)
      .then((resolved) => {
        if (resolved.state !== "NotConfigured" && !resolved.policyCode) {
          throw new Error("SLA preview không trả về SLA đã phát hành hợp lệ.");
        }
        if (!disposed) setSlaResolution(resolved);
      })
      .catch((error) => {
        if (!disposed) setSlaResolutionError(toTicketUserMessage(error, "Không thể xác định SLA cho phiếu yêu cầu."));
      })
      .finally(() => {
        if (!disposed) setIsResolvingSla(false);
      });
    return () => { disposed = true; };
  }, [currentScopeState, isLoadingSeverityCoverage, resolveOutOfScopeSla, resolveSlaConfiguration, selectedProjectId, severityConfigurationMessage, values.severityId]);

  React.useEffect(() => {
    const requestId = routingRequestRef.current + 1;
    routingRequestRef.current = requestId;
    setRoutingRecommendation(undefined);
    setRoutingError(undefined);
    setIsResolvingRouting(false);

    const customer = supportCustomers.find((item) => item.id === values.customerId);
    const project = supportProjects.find((item) => item.id === selectedProjectId);
    const severity = severityOptions.find((item) => item.id === values.severityId);
    if (!customer?.code || !project?.code || !severity?.code || !slaResolution?.policyCode || !resolveRoutingRecommendation) return;

    setIsResolvingRouting(true);
    void resolveRoutingRecommendation(buildTicketRoutingContext({
      customerKey: customer.code,
      projectKey: project.code,
      region: resolveTicketRoutingRegion(project.region, customer.region),
      severity: severity.code,
      slaKey: slaResolution.policyCode,
    }))
      .then((recommendation) => {
        if (routingRequestRef.current === requestId) setRoutingRecommendation(recommendation);
      })
      .catch((error: unknown) => {
        if (routingRequestRef.current === requestId) {
          setRoutingError(toTicketUserMessage(error, "Không thể lấy gợi ý nhóm hỗ trợ từ ADM."));
        }
      })
      .finally(() => {
        if (routingRequestRef.current === requestId) setIsResolvingRouting(false);
      });
  }, [
    resolveRoutingRecommendation,
    routingReloadToken,
    selectedProjectId,
    severityOptions,
    slaResolution,
    supportCustomers,
    supportProjects,
    values.customerId,
    values.severityId,
  ]);

  // Cascading scope updates
  const handleScopeChange = (field: string, value: number | string | boolean | undefined): void => {
    const scopeState = effectiveScopeState(values);
    const customerId = field === "customerId" ? value as number | undefined : undefined;
    const customerEmail = field === "customerId"
      ? supportCustomers.find((customer) => customer.id === customerId)?.email?.trim() || ""
      : "";
    const normalizedRequesterEmail = values.requesterEmail.trim().toLowerCase();
    const normalizedPreviousSuggestion = suggestedRequesterEmailRef.current?.trim().toLowerCase();
    const canApplyCustomerEmail = field === "customerId"
      && (!normalizedRequesterEmail
        || Boolean(normalizedPreviousSuggestion && normalizedRequesterEmail === normalizedPreviousSuggestion));
    const nextRequesterEmail = canApplyCustomerEmail ? customerEmail : values.requesterEmail;
    if (field === "customerId") {
      suggestedRequesterEmailRef.current = canApplyCustomerEmail && customerEmail ? customerEmail : undefined;
      if (canApplyCustomerEmail && customerEmail) {
        setErrors((current) => {
          if (!current.requesterEmail) return current;
          const next = { ...current };
          delete next.requesterEmail;
          return next;
        });
      }
    }
    if (scopeState === "OutOfScope" && field === "customerId") {
      // Customer is an optional existing-catalog association for OOS. It does
      // not change the OOS state or trigger the in-scope cascade.
      setValues((prev) => ({ ...prev, customerId, requesterEmail: nextRequesterEmail }));
      setErrors((current) => {
        if (!current.customerId) return current;
        const next = { ...current };
        delete next.customerId;
        return next;
      });
      return;
    }
    if (scopeState === "OutOfScope" && (field === "supportProjectId" || field === "projectId" || field === "deviceId")) {
      // Project and Device are still reserved for the later detail correction
      // flow; ignore stale UI events rather than creating a partial mapping.
      return;
    }
    if (field === "customerId") {
      serialLookupRequestRef.current += 1;
      setValues((prev) => ({
        ...prev,
        customerId,
        requesterEmail: nextRequesterEmail,
        supportProjectId: undefined,
        projectId: undefined,
        deviceId: undefined,
        serial: "",
        severityId: undefined,
        scopeStatus: undefined,
        scopeResolutionState: undefined,
      }));
      setSerialLookupStatus("idle");
      setSerialLookupMessage(undefined);
      setSerialProjectIds([]);
      return;
    }
    if (field === "supportProjectId" || field === "projectId") {
      const projId = value as number | undefined;
      const foundProj = supportProjects.find((p) => p.id === projId);
      const autoCustId = foundProj?.customerId;
      const keepSerialResolution = projId !== undefined && serialProjectIds.includes(projId);
      setValues((prev) => ({
        ...prev,
        supportProjectId: projId,
        projectId: projId,
        ...(autoCustId ? { customerId: autoCustId } : {}),
        deviceId: keepSerialResolution ? prev.deviceId : undefined,
        serial: keepSerialResolution ? prev.serial : "",
        severityId: undefined,
        scopeStatus: keepSerialResolution ? "InScope" : undefined,
        scopeResolutionState: keepSerialResolution ? "Matched" : undefined,
      }));
      if (!keepSerialResolution) setSerialProjectIds([]);
      return;
    }
    if (field === "deviceId") {
      const devId = value as number | undefined;
      const foundDev = supportDevices.find((d) => d.id === devId);
      const autoProjId = foundDev?.supportProjectId;
      const devSerial = foundDev?.serial || foundDev?.serialNumber;
      setValues((prev) => ({
        ...prev,
        deviceId: devId,
        ...(devSerial ? { serial: devSerial } : {}),
        ...(autoProjId ? { supportProjectId: autoProjId, projectId: autoProjId } : {}),
        scopeStatus: undefined,
        scopeResolutionState: devSerial && prev.customerId !== undefined && (autoProjId ?? prev.supportProjectId ?? prev.projectId) !== undefined ? "Matched" : undefined,
      }));
      return;
    }
    if (field === "serial") {
      const serialVal = (value as string) || "";
      serialLookupRequestRef.current += 1;
      setSerialLookupStatus("idle");
      setSerialLookupMessage(undefined);
      setSerialProjectIds([]);
      onSerialResolved?.(undefined);
      setSubmitError(undefined);
      setSubmitScopeError(undefined);
      setErrors((current) => {
        const next = { ...current };
        delete next.serial;
        delete next.customerId;
        delete next.supportProjectId;
        delete next.projectId;
        delete next.deviceId;
        delete next.severityId;
        return next;
      });
      setValues((prev) => ({
        ...prev,
        serial: serialVal,
        customerId: undefined,
        supportProjectId: undefined,
        projectId: undefined,
        deviceId: undefined,
        severityId: undefined,
        scopeStatus: undefined,
        scopeResolutionState: undefined,
      }));
      return;
    }
    setValues((prev) => ({ ...prev, [field]: value }));
  };

  /**
   * Apply a catalog device selection atomically.  A device option already
   * carries its serial and project, so routing it through the generic serial
   * change handler would incorrectly clear the Customer/Project cascade and
   * leave the form in an idle lookup state.  The manual Customer -> Project ->
   * Device flow is therefore treated as a confirmed in-scope selection.
   */
  const handleDeviceSelected = React.useCallback((option: ITicketDeviceOption): void => {
    const serial = (option.serial || option.serialNumber || "").trim();
    const optionProjectId = option.supportProjectId;
    serialLookupRequestRef.current += 1;
    setSerialProjectIds(optionProjectId === undefined ? [] : [optionProjectId]);
    setSerialLookupStatus(serial ? "found" : "idle");
    setSerialLookupMessage(serial
      ? "Đã chọn thiết bị trong danh mục và ghi nhận số sê-ri."
      : undefined);
    setValues((current) => {
      const projectId = optionProjectId ?? current.supportProjectId ?? current.projectId;
      return {
        ...current,
        deviceId: option.id,
        serial,
        supportProjectId: projectId,
        projectId,
        scopeStatus: serial && current.customerId !== undefined && projectId !== undefined ? "InScope" : undefined,
        scopeResolutionState: serial && current.customerId !== undefined && projectId !== undefined ? "Matched" : undefined,
      };
    });
    setErrors((current) => {
      const next = { ...current };
      delete next.serial;
      delete next.deviceId;
      return next;
    });
  }, []);

  const updateAssignment = React.useCallback((assignment: {
    assignedTeamId?: number;
    primaryAssigneeId?: string;
    collaboratorIds?: readonly string[];
    routingRegion?: string;
    assigneeRegion?: string;
    routingProjectKey?: string;
    routingDomainKey?: string;
    routingSpecializationKey?: string;
    routingTechnologyKey?: string;
    assignmentReady?: boolean;
  }): void => {
    setValues((current) => {
      const unchanged = current.assignedTeamId === assignment.assignedTeamId
        && current.primaryAssigneeId === assignment.primaryAssigneeId
        && JSON.stringify(current.collaboratorIds || []) === JSON.stringify(assignment.collaboratorIds || [])
        && current.routingRegion === assignment.routingRegion
        && current.assigneeRegion === assignment.assigneeRegion
        && current.routingProjectKey === assignment.routingProjectKey
        && current.routingDomainKey === assignment.routingDomainKey
        && current.routingSpecializationKey === assignment.routingSpecializationKey
        && current.routingTechnologyKey === assignment.routingTechnologyKey
        && current.assignmentReady === assignment.assignmentReady;
      return unchanged ? current : { ...current, ...assignment };
    });
    setErrors((current) => {
      if (!current.assignedTeamId && !current.primaryAssigneeId) return current;
      const next = { ...current };
      delete next.assignedTeamId;
      delete next.primaryAssigneeId;
      return next;
    });
  }, []);

  const checkSerial = React.useCallback(async (serialOverride?: string): Promise<void> => {
    const serialNumber = (serialOverride || values.serial).trim();
    if (!serialNumber) {
      setSerialLookupStatus("error");
      setSerialLookupMessage("Vui lòng nhập số sê-ri trước khi kiểm tra.");
      return;
    }
    if (isInvalidTicketSerial(serialNumber)) {
      setSerialLookupStatus("error");
      setSerialLookupMessage("Số sê-ri không hợp lệ. Không được dùng N/A, NA, Unknown hoặc Test.");
      setValues((current) => ({
        ...current,
        serial: serialNumber,
        customerId: undefined,
        supportProjectId: undefined,
        projectId: undefined,
        deviceId: undefined,
        scopeResolutionState: undefined,
        scopeStatus: undefined,
      }));
      return;
    }
    if (!resolveSerial) {
      setSerialLookupStatus("error");
      setSerialLookupMessage("Kết nối tra cứu số sê-ri chưa được thiết lập.");
      return;
    }

    const requestId = serialLookupRequestRef.current + 1;
    serialLookupRequestRef.current = requestId;
    // A new lookup invalidates every previous mapping. This also prevents a
    // slow response for an older SN from repopulating the form.
    setValues((current) => ({
      ...current,
      serial: serialNumber,
      customerId: undefined,
      supportProjectId: undefined,
      projectId: undefined,
      deviceId: undefined,
      severityId: undefined,
      scopeStatus: undefined,
    }));
    setSerialProjectIds([]);
    onSerialResolved?.(undefined);
    setSerialLookupStatus("checking");
    setSerialLookupMessage("Đang kiểm tra số sê-ri trong danh mục thiết bị...");
    try {
      const resolved = await resolveSerial(serialNumber);
      if (serialLookupRequestRef.current !== requestId) return;
      if (!resolved) {
        setValues((current) => ({
          ...current,
          serial: serialNumber,
          customerId: undefined,
          supportProjectId: undefined,
          projectId: undefined,
          deviceId: undefined,
          severityId: undefined,
          scopeStatus: "OutOfScope",
          scopeResolutionState: "OutOfScope",
        }));
        setSerialProjectIds([]);
        setSerialLookupStatus("notFound");
        setSerialLookupMessage("Không tìm thấy số sê-ri trong danh mục. Ticket sẽ được tạo Ngoài phạm vi; có thể chọn Khách hàng nếu đã có trong danh mục, còn Dự án và Thiết bị bổ sung sau.");
        return;
      }

      const resolvedProjects = resolved.projects || [];
      const hasMultipleProjects = resolvedProjects.length > 1;
      setValues((current) => ({
        ...current,
        serial: resolved.serialNumber,
        customerId: resolved.customerId,
        supportProjectId: hasMultipleProjects ? undefined : resolved.projectId,
        projectId: hasMultipleProjects ? undefined : resolved.projectId,
        deviceId: resolved.device.id,
        severityId: undefined,
        scopeStatus: hasMultipleProjects ? "NeedsReview" : "InScope",
        scopeResolutionState: hasMultipleProjects ? "NeedsReview" : "Matched",
      }));
      setErrors((current) => {
        const next = { ...current };
        delete next.serial;
        delete next.customerId;
        delete next.supportProjectId;
        delete next.projectId;
        delete next.deviceId;
        return next;
      });
      onSerialResolved?.(resolved);
      setSerialProjectIds(resolvedProjects.map((project) => project.id));
      setSerialLookupStatus("found");
      setSerialLookupMessage(resolvedProjects.length > 1
        ? `Đã tìm thấy thiết bị và ${resolvedProjects.length} dự án liên kết. Vui lòng chọn đúng Dự án trước khi tạo Ticket.`
        : "Đã tìm thấy thiết bị và tự động điền Khách hàng, Dự án, Thiết bị liên quan.");
    } catch (error) {
      if (serialLookupRequestRef.current !== requestId) return;
      console.error("[TKT_SERIAL_LOOKUP_FAILED]", { serialNumber, error });
      setValues((current) => ({ ...current, serial: serialNumber, scopeStatus: undefined }));
      setSerialLookupStatus("error");
      setSerialLookupMessage(toTicketSerialLookupMessage(error));
    }
  }, [onSerialResolved, resolveSerial, values.serial]);

  React.useEffect(() => {
    // Intake prefill must pass the same lookup as a manually selected serial.
    // Consume it once; rerenders and later user edits must not restart it.
    if (!initialSerialRef.current || !resolveSerial || serialLookupRequestRef.current !== 0) return;
    const serialNumber = initialSerialRef.current;
    initialSerialRef.current = "";
    void checkSerial(serialNumber);
  }, [checkSerial, resolveSerial]);

  const updateField = <K extends TicketFormField>(field: K, value: ITicketFormValues[K]): void => {
    if (field === "requesterEmail") suggestedRequesterEmailRef.current = undefined;
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Resolution preview comes only from the real SharePoint SLA mapping.
  const resolution = React.useMemo<ITicketSystemResolutionValues>(() => {
    const cust = supportCustomers.find((c) => c.id === values.customerId);
    const proj = supportProjects.find((p) => p.id === (values.supportProjectId ?? values.projectId));
    const dev = supportDevices.find((d) => d.id === values.deviceId);
    const sev = severityOptions.find((s) => s.id === values.severityId);

    const routingPresentation = deriveTicketRoutingPresentation({
      scopeResolutionState: currentScopeState,
      scopeStatus: values.scopeStatus,
      hasRoutingResolver: Boolean(resolveRoutingRecommendation),
      hasCustomerSelection: values.customerId !== undefined,
      customerCode: cust?.code,
      hasProjectSelection: selectedProjectId !== undefined,
      projectCode: proj?.code,
      hasSeveritySelection: values.severityId !== undefined,
      severityCode: sev?.code,
      isResolvingSla,
      slaResolutionError,
      slaNotConfigured: slaResolution?.state === "NotConfigured",
      slaPolicyCode: slaResolution?.policyCode,
      isResolvingRouting,
      routingError,
      routingRecommendation,
    });

    const formatTarget = (minutes: number | undefined, dueAt?: Date): string | undefined => {
      if (dueAt) return `Hạn ${dueAt.toLocaleString("vi-VN")}`;
      if (minutes === undefined) return undefined;
      return minutes % 60 === 0 ? `${minutes / 60} giờ` : `${minutes} phút`;
    };
    return {
      scopeStatus: values.scopeStatus,
      scopeResolutionState: currentScopeState,
      customerName: cust?.label,
      projectName: proj?.label,
      customerSupportEndAt: proj?.serviceEndDate,
      deviceName: dev?.label,
      serialNumber: values.serial,
      vendorSupportEndAt: dev?.supportEndAt,
      vendorSupportPeriods: dev?.supportPeriods,
      vendorSupportSource: dev?.supportSource,
      severityLevel: slaResolution?.severityLevel,
      slaName: slaResolution?.policyCode,
      slaNotConfigured: slaResolution?.state === "NotConfigured",
      firstResponseTarget: formatTarget(slaResolution?.responseMinutes, slaResolution?.responseDueAt),
      resolutionTarget: formatTarget(slaResolution?.resolutionMinutes, slaResolution?.resolutionDueAt),
      recommendedTeam: routingRecommendation?.suggestedTeam
        ? `${routingRecommendation.suggestedTeam.teamName} (${routingRecommendation.suggestedTeam.teamCode})`
        : undefined,
      routingRecommendation,
      routingPresentation,
      isProjectActive: currentScopeState === "OutOfScope" ? true : Boolean(proj && proj.isActive !== false),
      hasEnoughData: currentScopeState === "OutOfScope"
        ? Boolean(values.serial.trim() && slaResolution?.policyCode && values.priority && values.ticketType
          && selectedProjectId === undefined && values.deviceId === undefined)
        : Boolean(cust && proj && values.severityId && values.ticketType && slaResolution?.policyCode),
      isResolvingSla,
      slaResolutionError,
      isResolvingRouting,
      routingError,
      hasRoutingConnection: Boolean(resolveRoutingRecommendation),
    };
  }, [values, supportCustomers, supportProjects, supportDevices, severityOptions, selectedProjectId, resolveRoutingRecommendation, slaResolution, isResolvingSla, slaResolutionError, routingRecommendation, isResolvingRouting, routingError, currentScopeState]);

  // Confirm Summary
  const confirmSummary = React.useMemo<ITicketConfirmSummary>(() => {
    const cust = supportCustomers.find((c) => c.id === values.customerId);
    const proj = supportProjects.find((p) => p.id === (values.supportProjectId ?? values.projectId));
    const sev = severityOptions.find((s) => s.id === values.severityId);
    const channel = channelOptions.find((ch) => ch.id === values.channelId || ch.code === values.source);

    return {
      summary: values.summary,
      scopeStatus: values.scopeStatus,
      scopeResolutionState: currentScopeState,
      customerName: cust?.label,
      projectName: proj?.label,
      deviceName: resolution.deviceName,
      serialNumber: resolution.serialNumber || (values.serial?.trim() ? values.serial.trim() : undefined),
      requesterName: values.requesterName?.trim() || undefined,
      requesterEmail: values.requesterEmail?.trim() || undefined,
      channelLabel: channel?.label || channel?.code || values.source,
      severityLabel: resolution.severityLevel || sev?.label || sev?.code,
      priorityLabel: values.priority,
      ticketTypeLabel: formatTicketTypeDisplay(values.ticketType) || values.ticketType,
      slaName: resolution.slaName,
      firstResponseTarget: resolution.firstResponseTarget,
      resolutionTarget: resolution.resolutionTarget,
      recommendedTeam: resolution.recommendedTeam,
      attachmentsCount: values.attachments?.length || 0,
      isOverride: values.isOverride,
      overrideReason: values.overrideReason,
    };
  }, [values, supportCustomers, supportProjects, severityOptions, channelOptions, resolution, currentScopeState]);

  const initiateSubmit = (): void => {
    if (submitLockRef.current) return;
    const nextErrors = validateTicketForm(values);
    if (requireAssignment) {
      if (!values.assignedTeamId) nextErrors.assignedTeamId = "Vui lòng chọn nhóm phụ trách.";
      if (!values.primaryAssigneeId?.trim()) nextErrors.primaryAssigneeId = "Vui lòng chọn người xử lý chính.";
      if (values.assignedTeamId && values.primaryAssigneeId?.trim() && !values.assignmentReady) {
        nextErrors.assignedTeamId = "Vui lòng hoàn tất tiêu chí tìm nhân sự và chọn phân công hợp lệ.";
      }
    }
    if (severityConfigurationMessage && currentScopeState !== "OutOfScope") nextErrors.severityId = severityConfigurationMessage;
    if (values.isOverride && !values.overrideReason?.trim()) {
      nextErrors.overrideReason = "Vui lòng nhập lý do tạo ngoại lệ.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const canSkipSerialLookup = !values.serial.trim() && ticketTypeAllowsMissingSerial(values.ticketType);
    if (!canSkipSerialLookup && serialLookupStatus === "idle") {
      setSubmitError("Vui lòng kiểm tra số sê-ri trước khi tạo Ticket.");
      return;
    }
    if (!canSkipSerialLookup && serialLookupStatus === "checking") {
      setSubmitError("Đang kiểm tra số sê-ri. Vui lòng chờ kết quả.");
      return;
    }
    if (!canSkipSerialLookup && serialLookupStatus === "error") {
      setSubmitError("Chưa thể xác nhận số sê-ri. Vui lòng thử lại.");
      return;
    }
    if (serialLookupStatus === "found" && currentScopeState === "NeedsReview" && selectedProjectId === undefined) {
      setSubmitError("Thiết bị thuộc nhiều Dự án. Vui lòng chọn một Dự án trước khi tạo Ticket.");
      return;
    }
    if (isResolvingSla) {
      setSubmitError("Đang kiểm tra cấu hình SLA thật. Vui lòng chờ.");
      return;
    }
    if (!slaResolution || slaResolution.state === "NotConfigured" || slaResolutionError) {
      setSubmitError(slaResolutionError || (currentScopeState === "OutOfScope"
        ? "Không thể xác định SLA Ngoài phạm vi đã phát hành."
        : "Không thể xác định SLA đã phát hành cho dự án và mức độ nghiêm trọng đã chọn."));
      return;
    }
    setIsConfirmDialogOpen(true);
  };

  const confirmAndSubmit = async (): Promise<void> => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(undefined);
    setSubmitScopeError(undefined);
    try {
      await onSubmit(values);
      setIsConfirmDialogOpen(false);
    } catch (err) {
      const message = toTicketUserMessage(err, "Không thể tạo phiếu yêu cầu. Vui lòng thử lại.");
      const context = err && typeof err === "object"
        ? (err as { ticketContext?: ITicketCommandErrorContext }).ticketContext
        : undefined;
      setSubmitError(message);
      setSubmitScopeError(context ? { message, context } : undefined);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return {
    values,
    errors,
    isSubmitting,
    isConfirmDialogOpen,
    submitError,
    submitScopeError,
    createdTicketCode,
    resolution,
    confirmSummary,
    serialLookupStatus,
    serialLookupMessage,
    serialProjectIds,
    handleScopeChange,
    handleDeviceSelected,
    checkSerial,
    updateField,
    updateAssignment,
    initiateSubmit,
    confirmAndSubmit,
    retryRouting: () => setRoutingReloadToken((value) => value + 1),
    cancelConfirm: () => {
      if (!submitLockRef.current) setIsConfirmDialogOpen(false);
    },
    onCancel,
  };
};
