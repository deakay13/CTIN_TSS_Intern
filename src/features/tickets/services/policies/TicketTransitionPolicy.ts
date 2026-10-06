import type { TktStatus, TktWaitingReason } from "../../contracts/ITicketContracts";

const TRANSITIONS: Record<TktStatus, readonly TktStatus[]> = {
  New: ["Triage", "Cancelled"],
  Triage: ["Assigned", "InProgress", "Cancelled"],
  Assigned: ["InProgress", "Cancelled"],
  InProgress: ["Waiting", "Resolved", "Closed", "Cancelled"],
  Waiting: ["InProgress", "Cancelled"],
  Resolved: ["PendingApproval", "Closed"],
  PendingApproval: ["Closed", "InProgress"],
  Closed: ["InProgress"],
  Cancelled: ["New", "InProgress"],
};

export interface ITransitionCheck {
  readonly current: TktStatus;
  readonly target: TktStatus;
  readonly waitingReason?: TktWaitingReason;
  readonly hasAssignedTeam?: boolean;
  readonly hasPrimaryAssignee?: boolean;
  readonly hasResolution?: boolean;
  readonly hasCompleteClosureContent?: boolean;
  readonly hasApproval?: boolean;
}

export interface ITransitionDecision {
  readonly allowed: boolean;
  readonly reason?: string;
}

export function getAllowedTktTransitions(status: TktStatus): readonly TktStatus[] {
  return TRANSITIONS[status];
}

export function canTransitionTktStatus(current: TktStatus, target: TktStatus): boolean {
  return TRANSITIONS[current].indexOf(target) >= 0;
}

export function evaluateTktTransition(input: ITransitionCheck): ITransitionDecision {
  if (!canTransitionTktStatus(input.current, input.target)) {
    return { allowed: false, reason: `Transition ${input.current} → ${input.target} is not allowed.` };
  }
  if (input.target === "Waiting" && !input.waitingReason) {
    return { allowed: false, reason: "WaitingReason is required when status is Waiting." };
  }
  if (input.target === "InProgress" && (!input.hasAssignedTeam || !input.hasPrimaryAssignee)) {
    return { allowed: false, reason: "Assigned team and primary assignee are required before InProgress." };
  }
  if ((input.target === "Resolved" || input.target === "PendingApproval") && !input.hasResolution) {
    return { allowed: false, reason: "Resolution is required before resolving the ticket." };
  }
  if (input.target === "Closed" && !input.hasCompleteClosureContent) {
    return { allowed: false, reason: "Root cause, workaround and resolution are required before closing the ticket." };
  }
  if (input.target === "Closed" && input.current === "PendingApproval" && !input.hasApproval) {
    return { allowed: false, reason: "Approval is required before closing this ticket." };
  }
  return { allowed: true };
}

