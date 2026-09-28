import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";
import type { TicketSeverity } from "@features/supportCore";
import type { ITicket } from "../models/ITicket";
import type { SlaCheckStatus } from "../components/TicketActionPanel/TicketSlaCheckCard";

export interface ITriageFormValues {
  severityId?: number;
  severity?: TicketSeverity;
  ticketType: string;
  priority: string;
  categoryCode: string;
  isOverrideSla: boolean;
  overrideSlaReason: string;
}

export interface ITicketTriageSlaResolution {
  severityId?: number;
  severityLevel?: string;
  policyCode?: string;
  policyRevisionLabel?: string;
  state?: string;
  responseMinutes?: number;
  resolutionMinutes?: number;
  responseDueAt?: Date;
  resolutionDueAt?: Date;
}

export interface IUseTicketTriageVMOptions {
  ticket: ITicket;
  severities: readonly { id: number; code: string; label?: string }[];
  resolveSlaConfiguration?(projectId: number, severityId: number): Promise<ITicketTriageSlaResolution>;
  /** Resolves the published SLA used by a Ticket without a Project. */
  resolveOutOfScopeSla?(): Promise<ITicketTriageSlaResolution>;
  slaConfigurationError?: string;
  isLoadingSeverities?: boolean;
  onSubmitTriage(values: ITriageFormValues): Promise<void> | void;
}

export const useTicketTriageVM = ({
  ticket,
  severities = [],
  resolveSlaConfiguration,
  resolveOutOfScopeSla,
  slaConfigurationError,
  isLoadingSeverities = false,
  onSubmitTriage,
}: IUseTicketTriageVMOptions) => {
  const [values, setValues] = React.useState<ITriageFormValues>(() => ({
    severityId: ticket.severityId,
    severity: ticket.severity,
    ticketType: ticket.ticketType || "",
    priority: ticket.priority || "",
    categoryCode: String(ticket.categoryId || ""),
    isOverrideSla: false,
    overrideSlaReason: "",
  }));
  const [errors, setErrors] = React.useState<Partial<Record<keyof ITriageFormValues, string>>>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSuccess, setIsSuccess] = React.useState(false);
  const [isResolvingSla, setIsResolvingSla] = React.useState(false);
  const [slaResolutionError, setSlaResolutionError] = React.useState<string | undefined>();
  const [slaResolution, setSlaResolution] = React.useState<{
    severityId?: number;
    severityLevel?: string;
    policyCode?: string;
    policyRevisionLabel?: string;
    state?: string;
    responseMinutes?: number;
    resolutionMinutes?: number;
    responseDueAt?: Date;
    resolutionDueAt?: Date;
  } | undefined>();
  const isOutOfScope = ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";
  const projectSlaSeverityId = isOutOfScope ? undefined : values.severityId;

  React.useEffect(() => {
    let disposed = false;
    setSlaResolution(undefined);
    setSlaResolutionError(undefined);

    if (isOutOfScope) {
      if (!resolveOutOfScopeSla) {
        setIsResolvingSla(false);
        setSlaResolutionError("Chưa cấu hình SLA Ngoài phạm vi cho Ticket.");
        return () => { disposed = true; };
      }
      setIsResolvingSla(true);
      void resolveOutOfScopeSla()
        .then((resolved) => {
          if (disposed) return;
          setSlaResolution(resolved);
          if (resolved.severityId) {
            setValues((previous) => ({
              ...previous,
              severityId: resolved.severityId,
            }));
          }
        })
        .catch((error: unknown) => {
          if (!disposed) setSlaResolutionError(toTicketUserMessage(error, "Không thể xác định SLA Ngoài phạm vi."));
        })
        .finally(() => { if (!disposed) setIsResolvingSla(false); });
      return () => { disposed = true; };
    }

    if (!ticket.supportProjectId || !values.severityId || !resolveSlaConfiguration) {
      setIsResolvingSla(false);
      return () => { disposed = true; };
    }
    setIsResolvingSla(true);
    void resolveSlaConfiguration(ticket.supportProjectId, values.severityId)
      .then((resolved) => { if (!disposed) setSlaResolution(resolved); })
      .catch((error: unknown) => {
        if (!disposed) setSlaResolutionError(toTicketUserMessage(error, "Không thể xác định SLA cho phiếu yêu cầu."));
      })
      .finally(() => { if (!disposed) setIsResolvingSla(false); });
    return () => { disposed = true; };
  }, [isOutOfScope, projectSlaSeverityId, resolveOutOfScopeSla, resolveSlaConfiguration, ticket.supportProjectId]);

  React.useEffect(() => {
    setValues((previous) => ({
      ...previous,
      severityId: ticket.severityId,
      severity: ticket.severity,
      ticketType: ticket.ticketType || previous.ticketType,
      priority: ticket.priority || previous.priority,
    }));
  }, [ticket]);

  React.useEffect(() => {
    if (isLoadingSeverities || ticket.severityId || values.severityId || severities.length !== 1) return;
    const onlySeverity = severities[0];
    setValues((previous) => ({
      ...previous,
      severityId: onlySeverity.id,
      severity: onlySeverity.code as ITriageFormValues["severity"],
    }));
  }, [isLoadingSeverities, severities, ticket.severityId, values.severityId]);

  React.useEffect(() => {
    if (!isOutOfScope || !values.severityId) return;
    const selected = severities.find((severity) => severity.id === values.severityId);
    if (!selected || values.severity === selected.code) return;
    setValues((previous) => ({ ...previous, severity: selected.code as ITriageFormValues["severity"] }));
  }, [isOutOfScope, severities, values.severity, values.severityId]);

  const slaCheckStatus = React.useMemo<SlaCheckStatus>(() => {
    if (isLoadingSeverities || isResolvingSla) return "loading";
    if (slaConfigurationError || slaResolutionError) return "invalid";
    if (!values.severityId || !severities.some((severity) => severity.id === values.severityId)) return "invalid";
    if (isOutOfScope) {
      if (slaResolution?.state === "NotConfigured" || !slaResolution?.policyCode) return "invalid";
      if (slaResolution.severityId && values.severityId !== slaResolution.severityId) return "invalid";
      return "valid";
    }
    if (slaResolution?.state === "NotConfigured") return "notConfigured";
    if (slaResolution?.policyCode) return "valid";
    if (!ticket.slaSnapshot?.policyCode) return "invalid";
    if (values.severityId !== ticket.severityId && !slaResolution) return "invalid";
    return "valid";
  }, [isLoadingSeverities, isOutOfScope, isResolvingSla, severities, slaConfigurationError, slaResolutionError, ticket, values.severityId, slaResolution]);

  const updateField = <K extends keyof ITriageFormValues>(field: K, value: ITriageFormValues[K]): void => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const validate = (): boolean => {
    const nextErrors: Partial<Record<keyof ITriageFormValues, string>> = {};
    if (!values.severityId || !severities.some((severity) => severity.id === values.severityId)) {
      nextErrors.severityId = isOutOfScope
        ? "SLA Ngoài phạm vi chưa xác định được mức độ nghiêm trọng. Vui lòng thử lại."
        : "Vui lòng chọn mức độ nghiêm trọng đã được cấu hình SLA cho dự án.";
    }
    if (!values.ticketType) nextErrors.ticketType = "Vui lòng chọn loại phiếu yêu cầu.";
    if (slaCheckStatus === "loading") {
      nextErrors.overrideSlaReason = "Đang kiểm tra cấu hình chính sách dịch vụ. Vui lòng chờ.";
    } else if (isOutOfScope && (slaCheckStatus === "invalid" || slaCheckStatus === "notConfigured")) {
      nextErrors.overrideSlaReason = "Không thể phân loại vì SLA Ngoài phạm vi chưa được xác định hợp lệ.";
    } else if ((slaCheckStatus === "invalid" || slaCheckStatus === "notConfigured") && !values.isOverrideSla) {
      nextErrors.overrideSlaReason = "Không thể phân loại khi chưa có SLA đã phát hành hợp lệ hoặc quyền xử lý ngoại lệ.";
    } else if ((slaCheckStatus === "invalid" || slaCheckStatus === "notConfigured") && values.isOverrideSla && !values.overrideSlaReason.trim()) {
      nextErrors.overrideSlaReason = "Vui lòng nhập lý do tiếp tục ngoại lệ SLA.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitTriage = async (): Promise<boolean> => {
    if (!validate()) return false;
    setIsSubmitting(true);
    try {
      await onSubmitTriage(values);
      setIsSuccess(true);
      return true;
    } catch {
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    values,
    errors,
    isSubmitting,
    isSuccess,
    slaCheckStatus,
    isResolvingSla,
    slaResolution,
    slaResolutionError,
    updateField,
    submitTriage,
    resetSuccess: () => setIsSuccess(false),
  };
};
