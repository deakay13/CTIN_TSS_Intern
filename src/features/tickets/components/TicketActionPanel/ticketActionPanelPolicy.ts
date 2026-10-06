import type { ITicket } from "../../models/ITicket";
import type { TicketActionType } from "./TicketActionPanel";

const capabilityByAction: Partial<Record<TicketActionType, string>> = {
  triage: "canTriage", assign: "canAssign", status: "canWait", resolve: "canResolve",
  waitApproval: "canApprovePause",
  close: "canClose", approve: "canApprove", reject: "canReject", reopen: "canReopen",
  cancel: "canCancel", escalate: "canEscalate", worklog: "canWorklog", milestone: "canMilestone",
  resolutionContent: "canUpdateResolutionContent",
  correctScope: "canCorrectScope",
};

export const hasTicketActionCapability = (
  action: TicketActionType,
  ticket: ITicket | null,
  capabilities: Readonly<Record<string, boolean>> | undefined,
): boolean => {
  if (action === "status") return (ticket?.status as string) === "InProgress" && capabilities?.canWait === true;
  if (action === "correctScope" && (ticket?.status === "Resolved" || ticket?.status === "Closed" || ticket?.status === "Cancelled")) return false;
  if (action === "editMetadata") {
    const status = ticket?.status as string | undefined;
    return (
      status === "New" ||
      status === "Triage" ||
      status === "Triaged" ||
      status === "Assigned"
    );
  }
  const capability = capabilityByAction[action];
  return action === "menu" || Boolean(capability && capabilities?.[capability]);
};

export const getTicketActionCatalogMode = (action: TicketActionType): "triage" | "assignment" | "idle" =>
  action === "triage" ? "triage" : action === "assign" ? "assignment" : "idle";

export interface ITicketActionAvailabilityInput {
  readonly ticket: ITicket;
  readonly capabilities: Readonly<Record<string, boolean>> | undefined;
  readonly hasTriageHandler: boolean;
  readonly hasAssignmentHandler: boolean;
  readonly hasResolveHandler: boolean;
  readonly hasCloseHandler: boolean;
  readonly hasWorklogHandler: boolean;
  readonly hasResolutionContentHandler: boolean;
  readonly hasMilestoneHandler: boolean;
}

export interface ITicketActionAvailability {
  readonly currentStatus: string;
  readonly isNewStatus: boolean;
  readonly isAssigned: boolean;
  readonly canTriage: boolean;
  readonly canAssign: boolean;
  readonly canResolve: boolean;
  readonly canClose: boolean;
  readonly canWorklog: boolean;
  readonly canUpdateResolutionContent: boolean;
  readonly canMilestone: boolean;
}

export const getTicketActionAvailability = (input: ITicketActionAvailabilityInput): ITicketActionAvailability => {
  const currentStatus = (input.ticket.status as string) || "New";
  const allows = (capability: string): boolean => input.capabilities?.[capability] === true;
  const isAssigned = Boolean(input.ticket.assigneeEmail?.trim()) &&
    (currentStatus === "Assigned" || currentStatus === "InProgress");
  return {
    currentStatus,
    isNewStatus: currentStatus === "New",
    isAssigned,
    canTriage: input.hasTriageHandler && allows("canTriage") && (currentStatus === "New" || currentStatus === "Triage"),
    canAssign: input.hasAssignmentHandler && allows("canAssign") && (currentStatus === "Triage" || currentStatus === "Assigned" || currentStatus === "InProgress"),
    canResolve: input.hasResolveHandler && allows("canResolve") && currentStatus === "InProgress",
    canClose: input.hasCloseHandler && allows("canClose") && (currentStatus === "InProgress" || currentStatus === "Resolved"),
    canWorklog: input.hasWorklogHandler && allows("canWorklog") && currentStatus === "InProgress",
    canUpdateResolutionContent: input.hasResolutionContentHandler && allows("canUpdateResolutionContent") && (currentStatus === "InProgress" || currentStatus === "Waiting"),
    canMilestone: input.hasMilestoneHandler && allows("canMilestone") && currentStatus === "InProgress",
  };
};

export const formatSlaConfigurationIssue = (code?: string): string => {
  switch (code) {
    case "NotEffective": return "Cấu hình SLA của dự án chưa có hiệu lực tại thời điểm hiện tại.";
    case "NotPublished": return "SLA được ánh xạ cho dự án chưa ở trạng thái Đã phát hành.";
    case "SeverityMismatch": return "Mức độ nghiêm trọng trong ánh xạ không khớp với định nghĩa SLA.";
    case "PriorityConflict": return "Có nhiều cấu hình SLA cùng có hiệu lực cho dự án và mức độ nghiêm trọng này.";
    case "MissingCalendar": return "Định nghĩa SLA chưa được cấu hình lịch làm việc.";
    case "NoMapping":
    default: return "Dự án chưa có cấu hình SLA đã phát hành theo mức độ nghiêm trọng.";
  }
};
