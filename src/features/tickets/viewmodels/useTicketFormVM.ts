import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { ITicketCustomerOption, ITicketDeviceOption, ITicketScopeError, ITicketScopeProjectOption } from "../components/TicketForm/TicketScopeFields";
import type { ITicketPriorityOption, ITicketSeverityOption, ITicketTypeOption } from "../components/TicketForm/TicketClassificationFields";
import type { IAttachmentItem } from "../components/TicketForm/TicketAttachmentField";
import type { ITicketSystemResolutionValues } from "../components/TicketForm/TicketSystemResolutionCard";
import type { ITicketConfirmSummary } from "../components/TicketForm/TicketConfirmDialog";
import { validateTicketForm, type TicketFormErrors, type TicketFormField } from "../components/TicketForm/TicketFormValidation";
import type { ITicketRoutingContext, ITicketRoutingRecommendation } from "../contracts/ITicketDependencyGateways";
import { buildTicketRoutingContext, resolveTicketRoutingRegion } from "../services/policies/TicketRoutingContextPolicy";
import type { ITicketCommandErrorContext } from "../contracts/ITicketContracts";

export interface ITicketFormValues {
  summary: string;
  description?: string;
  requesterName?: string;
  requesterEmail: string;
  source: TicketSource;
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
  attachments?: readonly IAttachmentItem[];
}

export interface IUseTicketFormVMOptions {
  initialValues: ITicketFormValues;
  supportCustomers?: readonly ITicketCustomerOption[];
  supportProjects?: readonly ITicketScopeProjectOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  preferredSeverityId?: number;
  severityConfigurationMessage?: string;
  isLoadingSeverityCoverage?: boolean;
  resolveSlaConfiguration?(projectId: number, severityId: number): Promise<{
    policyCode?: string;
    policyRevisionLabel?: string;
    state?: string;
    responseMinutes?: number;
    resolutionMinutes?: number;
    responseDueAt?: Date;
    resolutionDueAt?: Date;
  }>;
  resolveRoutingRecommendation?(context: ITicketRoutingContext): Promise<ITicketRoutingRecommendation>;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
  onCancel?(): void;
}

export const useTicketFormVM = ({
  initialValues,
  supportCustomers = [],
  supportProjects = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions = [],
  preferredSeverityId,
  severityConfigurationMessage,
  isLoadingSeverityCoverage = false,
  resolveSlaConfiguration,
  resolveRoutingRecommendation,
  onSubmit,
  onCancel,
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
  }));

  const [errors, setErrors] = React.useState<TicketFormErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const submitLockRef = React.useRef(false);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | undefined>();
  const [submitScopeError, setSubmitScopeError] = React.useState<ITicketScopeError | undefined>();
  const [createdTicketCode, setCreatedTicketCode] = React.useState<string | undefined>();
  const [slaResolution, setSlaResolution] = React.useState<{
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
  }, [preferredSeverityId, severityConfigurationMessage]);

  const selectedProjectId = values.supportProjectId ?? values.projectId;
  React.useEffect(() => {
    let disposed = false;
    setSlaResolution(undefined);
    setSlaResolutionError(undefined);
    setIsResolvingSla(false);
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
  }, [isLoadingSeverityCoverage, resolveSlaConfiguration, selectedProjectId, severityConfigurationMessage, values.severityId]);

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
    if (field === "customerId") {
      const custId = value as number | undefined;
      setValues((prev) => ({
        ...prev,
        customerId: custId,
        supportProjectId: undefined,
        projectId: undefined,
        deviceId: undefined,
        serial: "",
        severityId: undefined,
      }));
      return;
    }
    if (field === "supportProjectId" || field === "projectId") {
      const projId = value as number | undefined;
      const foundProj = supportProjects.find((p) => p.id === projId);
      const autoCustId = foundProj?.customerId;
      setValues((prev) => ({
        ...prev,
        supportProjectId: projId,
        projectId: projId,
        ...(autoCustId ? { customerId: autoCustId } : {}),
        deviceId: undefined,
        serial: "",
        severityId: undefined,
      }));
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
      }));
      return;
    }
    if (field === "serial") {
      const serialVal = (value as string) || "";
      const foundDev = supportDevices.find(
        (d) => (d.serial || d.serialNumber || "").trim().toLowerCase() === serialVal.trim().toLowerCase(),
      );
      const autoDevId = foundDev?.id;
      const autoProjId = foundDev?.supportProjectId;
      const foundProj = autoProjId ? supportProjects.find((p) => p.id === autoProjId) : undefined;
      const autoCustId = foundProj?.customerId;
      setValues((prev) => ({
        ...prev,
        serial: serialVal,
        ...(autoDevId ? { deviceId: autoDevId } : {}),
        ...(autoProjId ? { supportProjectId: autoProjId, projectId: autoProjId } : {}),
        ...(autoCustId ? { customerId: autoCustId } : {}),
      }));
      return;
    }
    setValues((prev) => ({ ...prev, [field]: value }));
  };

  const updateField = <K extends TicketFormField>(field: K, value: ITicketFormValues[K]): void => {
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
    const formatTarget = (minutes: number | undefined, dueAt?: Date): string | undefined => {
      if (dueAt) return `Hạn ${dueAt.toLocaleString("vi-VN")}`;
      if (minutes === undefined) return undefined;
      return minutes % 60 === 0 ? `${minutes / 60} giờ` : `${minutes} phút`;
    };
    return {
      customerName: cust?.label,
      projectName: proj?.label,
      deviceName: dev?.label,
      serialNumber: values.serial,
      slaName: slaResolution?.policyCode,
      slaNotConfigured: slaResolution?.state === "NotConfigured",
      firstResponseTarget: formatTarget(slaResolution?.responseMinutes, slaResolution?.responseDueAt),
      resolutionTarget: formatTarget(slaResolution?.resolutionMinutes, slaResolution?.resolutionDueAt),
      recommendedTeam: routingRecommendation?.suggestedTeam
        ? `${routingRecommendation.suggestedTeam.teamName} (${routingRecommendation.suggestedTeam.teamCode})`
        : undefined,
      routingRecommendation,
      isProjectActive: Boolean(proj && proj.isActive !== false),
      hasEnoughData: Boolean(cust && proj && values.severityId && values.ticketType),
      isResolvingSla,
      slaResolutionError,
      isResolvingRouting,
      routingError,
    };
  }, [values, supportCustomers, supportProjects, supportDevices, slaResolution, isResolvingSla, slaResolutionError, routingRecommendation, isResolvingRouting, routingError]);

  // Confirm Summary
  const confirmSummary = React.useMemo<ITicketConfirmSummary>(() => {
    const cust = supportCustomers.find((c) => c.id === values.customerId);
    const proj = supportProjects.find((p) => p.id === (values.supportProjectId ?? values.projectId));
    const sev = severityOptions.find((s) => s.id === values.severityId);

    return {
      summary: values.summary,
      customerName: cust?.label,
      projectName: proj?.label,
      severityLabel: sev?.label || sev?.code,
      priorityLabel: values.priority,
      ticketTypeLabel: values.ticketType,
      slaName: resolution.slaName,
      recommendedTeam: resolution.recommendedTeam,
      isOverride: values.isOverride,
      overrideReason: values.overrideReason,
    };
  }, [values, supportCustomers, supportProjects, severityOptions, resolution]);

  const initiateSubmit = (): void => {
    if (submitLockRef.current) return;
    const nextErrors = validateTicketForm(values);
    if (severityConfigurationMessage) nextErrors.severityId = severityConfigurationMessage;
    if (values.isOverride && !values.overrideReason?.trim()) {
      nextErrors.overrideReason = "Vui lòng nhập lý do tạo ngoại lệ.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (isResolvingSla) {
      setSubmitError("Đang kiểm tra cấu hình SLA thật. Vui lòng chờ.");
      return;
    }
    if (!slaResolution || slaResolution.state === "NotConfigured" || slaResolutionError) {
      setSubmitError(slaResolutionError || "Không thể xác định SLA đã phát hành cho dự án và mức độ nghiêm trọng đã chọn.");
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
    handleScopeChange,
    updateField,
    initiateSubmit,
    confirmAndSubmit,
    retryRouting: () => setRoutingReloadToken((value) => value + 1),
    cancelConfirm: () => {
      if (!submitLockRef.current) setIsConfirmDialogOpen(false);
    },
    onCancel,
  };
};
