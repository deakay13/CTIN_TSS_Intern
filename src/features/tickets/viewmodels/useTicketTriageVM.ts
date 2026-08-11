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
  selectedTeamCode: string;
  routingOverrideReason: string;
  isOverrideSla: boolean;
  overrideSlaReason: string;
}

export interface IUseTicketTriageVMOptions {
  ticket: ITicket;
  severities: readonly { id: number; code: string; label?: string }[];
  technologies: readonly ITicketTechnologyOption[];
  ticketTypes: readonly ITicketTriageOption[];
  availableTeams: readonly { value: string; label: string }[];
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
  availableTeams = [],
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
    selectedTeamCode: ticket.assignedTeamId ? String(ticket.assignedTeamId) : "",
    routingOverrideReason: "",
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
      .catch((error: unknown) => {
        if (!disposed) setSlaResolutionError(toTicketUserMessage(error, "Không thể xác định SLA cho phiếu yêu cầu."));
      })
      .then((resolved) => {
        if (!disposed && resolved) setSlaResolution(resolved);
      })
      .finally(() => {
        if (!disposed) setIsResolvingSla(false);
      });
    return () => { disposed = true; };
  }, [resolveSlaConfiguration, ticket.supportProjectId, values.severityId]);

  // Sync initial values
  React.useEffect(() => {
    setValues((prev) => ({
      ...prev,
      severityId: ticket.severityId,
      severity: ticket.severity,
      // Chỉ lấy từ ticket thật; không dùng hardcode fallback
      technologyKey: ticket.technologyKey || prev.technologyKey,
      ticketType: ticket.ticketType || prev.ticketType,
      priority: ticket.priority || prev.priority,
      selectedTeamCode: prev.selectedTeamCode,
    }));
  }, [ticket]);

  // SLA Resolution Check status computation
  const slaCheckStatus = React.useMemo<SlaCheckStatus>(() => {
    if (isResolvingSla) return "loading";
    if (slaConfigurationError || slaResolutionError) return "invalid";
    if (!ticket.slaSnapshot?.policyCode) {
      return "invalid";
    }
    if (values.severityId !== ticket.severityId && !slaResolution) return "invalid";
    return "valid";
  }, [isResolvingSla, slaConfigurationError, slaResolutionError, ticket, values.severityId, slaResolution]);

  // Routing is resolved by the SharePoint routing gateway during triage.
  // The UI must not invent a first team or a hardcoded team code.
  const admRecommendation = React.useMemo(() => {
    return {
      teamCode: "",
      teamName: "",
    };
  }, []);

  const updateField = <K extends keyof ITriageFormValues>(field: K, val: ITriageFormValues[K]): void => {
    setValues((prev) => ({ ...prev, [field]: val }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validate = (): boolean => {
    const nextErrors: Partial<Record<keyof ITriageFormValues, string>> = {};
    if (!values.severityId) {
      nextErrors.severityId = "Vui lòng chọn mức độ nghiêm trọng (Severity).";
    }
    if (!values.technologyKey?.trim()) {
      nextErrors.technologyKey = "Vui lòng chọn công nghệ.";
    } else if (!technologies.some((technology) => technology.key === values.technologyKey)) {
      nextErrors.technologyKey = "Công nghệ đã chọn không còn hoạt động trong TeamScopes.";
    }
    if (!values.ticketType) {
      nextErrors.ticketType = "Vui lòng chọn loại phiếu yêu cầu.";
    }
    if (!values.selectedTeamCode?.trim()) {
      nextErrors.selectedTeamCode = "Vui lòng chọn nhóm xử lý dự kiến.";
    }

    const isDiffFromAdm =
      values.selectedTeamCode &&
      admRecommendation.teamCode &&
      values.selectedTeamCode.toLowerCase() !== admRecommendation.teamCode.toLowerCase();

    if (isDiffFromAdm && !values.routingOverrideReason?.trim()) {
      nextErrors.routingOverrideReason = "Vui lòng nhập lý do chọn nhóm khác với đề xuất ADM.";
    }

    if (slaCheckStatus === "loading") {
      nextErrors.overrideSlaReason = "Đang kiểm tra cấu hình SLA thật. Vui lòng chờ.";
    } else if (slaCheckStatus === "invalid" && !values.isOverrideSla) {
      nextErrors.overrideSlaReason = "Không thể phân loại khi chưa có SLA Published hợp lệ hoặc quyền override.";
    } else if (slaCheckStatus === "invalid" && values.isOverrideSla && !values.overrideSlaReason?.trim()) {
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
    } catch (err) {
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
    admRecommendation,
    updateField,
    submitTriage,
    resetSuccess: () => setIsSuccess(false),
  };
};
