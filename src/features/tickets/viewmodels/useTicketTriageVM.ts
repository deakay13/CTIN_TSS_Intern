import * as React from "react";
import type { TicketSeverity } from "@features/supportCore";
import type { ITicket } from "../models/ITicket";
import type { ITicketCategoryOption, ITicketTriageOption } from "../models/ITicketTriage";
import type { SlaCheckStatus } from "../components/TicketActionPanel/TicketSlaCheckCard";

export interface ITriageFormValues {
  severityId?: number;
  severity?: TicketSeverity;
  technology: string;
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
  technologies: readonly ITicketCategoryOption[];
  ticketTypes: readonly ITicketTriageOption[];
  availableTeams: readonly { value: string; label: string }[];
  onSubmitTriage(values: ITriageFormValues): Promise<void> | void;
}

export const useTicketTriageVM = ({
  ticket,
  severities = [],
  technologies = [],
  ticketTypes = [],
  availableTeams = [],
  onSubmitTriage,
}: IUseTicketTriageVMOptions) => {
  const [values, setValues] = React.useState<ITriageFormValues>(() => ({
    severityId: ticket.severityId,
    severity: ticket.severity,
    technology: (ticket as any).technology || "",
    ticketType: ticket.ticketType || "",
    priority: ticket.priority || "",
    categoryCode: (ticket as any).categoryCode || String(ticket.categoryId || ""),
    selectedTeamCode: ticket.assignedTeamId ? String(ticket.assignedTeamId) : (availableTeams[0]?.value ?? ""),
    routingOverrideReason: (ticket as any).routingOverrideReason || "",
    isOverrideSla: false,
    overrideSlaReason: "",
  }));

  const [errors, setErrors] = React.useState<Partial<Record<keyof ITriageFormValues, string>>>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSuccess, setIsSuccess] = React.useState(false);

  // Sync initial values
  React.useEffect(() => {
    setValues((prev) => ({
      ...prev,
      severityId: ticket.severityId,
      severity: ticket.severity,
      // Chỉ lấy từ ticket thật; không dùng hardcode fallback
      technology: (ticket as any).technology || prev.technology,
      ticketType: ticket.ticketType || prev.ticketType,
      priority: ticket.priority || prev.priority,
      selectedTeamCode: prev.selectedTeamCode || (availableTeams[0]?.value ?? ""),
    }));
  }, [ticket, availableTeams]);

  // SLA Resolution Check status computation
  const slaCheckStatus = React.useMemo<SlaCheckStatus>(() => {
    const hasProject = Boolean(ticket.projectSnapshot?.name || (ticket as any).projectName || (ticket as any).projectCode);
    if (!hasProject) {
      return "invalid";
    }
    return "valid";
  }, [ticket]);

  // ADM Recommended Team computation
  const admRecommendation = React.useMemo(() => {
    const defaultTeam = availableTeams[0];
    return {
      teamCode: defaultTeam?.value || "T001",
      teamName: defaultTeam?.label || "Network Support Bắc (T001)",
    };
  }, [availableTeams]);

  // Auto-set selected team to ADM recommendation if not chosen
  React.useEffect(() => {
    if (!values.selectedTeamCode && admRecommendation.teamCode) {
      setValues((prev) => ({ ...prev, selectedTeamCode: admRecommendation.teamCode }));
    }
  }, [admRecommendation.teamCode]);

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
    if (!values.technology?.trim()) {
      nextErrors.technology = "Vui lòng chọn lĩnh vực công nghệ.";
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

    if (slaCheckStatus === "invalid" && values.isOverrideSla && !values.overrideSlaReason?.trim()) {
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
    admRecommendation,
    updateField,
    submitTriage,
    resetSuccess: () => setIsSuccess(false),
  };
};
