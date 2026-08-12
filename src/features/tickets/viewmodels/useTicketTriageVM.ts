import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";
import type { TicketSeverity } from "@features/supportCore";
import type { ITicket } from "../models/ITicket";
import type { ITicketTriageOption } from "../models/ITicketTriage";
import type { ITicketTechnologyOption } from "../contracts/ITicketDependencyGateways";
import type { SlaCheckStatus } from "../components/TicketActionPanel/TicketSlaCheckCard";

export interface ITriageFormValues {
  severityId?: number;
  severity?: TicketSeverity;
  technologyKey: string;
  ticketType: string;
  priority: string;
  categoryCode: string;
  isOverrideSla: boolean;
  overrideSlaReason: string;
}

export interface IUseTicketTriageVMOptions {
  ticket: ITicket;
  severities: readonly { id: number; code: string; label?: string }[];
  technologies: readonly ITicketTechnologyOption[];
  ticketTypes: readonly ITicketTriageOption[];
  resolveSlaConfiguration?(projectId: number, severityId: number): Promise<{
    policyCode: string;
    policyRevisionLabel: string;
    responseMinutes: number;
    resolutionMinutes?: number;
  }>;
  slaConfigurationError?: string;
  onSubmitTriage(values: ITriageFormValues): Promise<void> | void;
}

export const useTicketTriageVM = ({
  ticket,
  severities = [],
  technologies = [],
  ticketTypes = [],
  resolveSlaConfiguration,
  slaConfigurationError,
  onSubmitTriage,
}: IUseTicketTriageVMOptions) => {
  const [values, setValues] = React.useState<ITriageFormValues>(() => ({
    severityId: ticket.severityId,
    severity: ticket.severity,
    technologyKey: ticket.technologyKey || "",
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
    policyCode: string;
    policyRevisionLabel: string;
    responseMinutes: number;
    resolutionMinutes?: number;
  } | undefined>();

  React.useEffect(() => {
    let disposed = false;
    setSlaResolution(undefined);
    setSlaResolutionError(undefined);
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
  }, [resolveSlaConfiguration, ticket.supportProjectId, values.severityId]);

  React.useEffect(() => {
    setValues((previous) => ({
      ...previous,
      severityId: ticket.severityId,
      severity: ticket.severity,
      technologyKey: ticket.technologyKey || previous.technologyKey,
      ticketType: ticket.ticketType || previous.ticketType,
      priority: ticket.priority || previous.priority,
    }));
  }, [ticket]);

  const slaCheckStatus = React.useMemo<SlaCheckStatus>(() => {
    if (isResolvingSla) return "loading";
    if (slaConfigurationError || slaResolutionError) return "invalid";
    if (!ticket.slaSnapshot?.policyCode) return "invalid";
    if (values.severityId !== ticket.severityId && !slaResolution) return "invalid";
    return "valid";
  }, [isResolvingSla, slaConfigurationError, slaResolutionError, ticket, values.severityId, slaResolution]);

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
    if (!values.severityId) nextErrors.severityId = "Vui lòng chọn mức độ nghiêm trọng.";
    if (!values.technologyKey.trim()) {
      nextErrors.technologyKey = "Vui lòng chọn công nghệ.";
    } else if (!technologies.some((technology) => technology.key === values.technologyKey)) {
      nextErrors.technologyKey = "Công nghệ đã chọn không còn thuộc phạm vi hỗ trợ đang hoạt động.";
    }
    if (!values.ticketType) nextErrors.ticketType = "Vui lòng chọn loại phiếu yêu cầu.";
    if (slaCheckStatus === "loading") {
      nextErrors.overrideSlaReason = "Đang kiểm tra cấu hình chính sách dịch vụ. Vui lòng chờ.";
    } else if (slaCheckStatus === "invalid" && !values.isOverrideSla) {
      nextErrors.overrideSlaReason = "Không thể phân loại khi chưa có SLA đã phát hành hợp lệ hoặc quyền xử lý ngoại lệ.";
    } else if (slaCheckStatus === "invalid" && values.isOverrideSla && !values.overrideSlaReason.trim()) {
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
