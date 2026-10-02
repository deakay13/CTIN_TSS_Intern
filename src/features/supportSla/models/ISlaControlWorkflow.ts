import type { IBusinessCalendar } from "./IBusinessCalendar";
import type { ISlaProjectSlaMapping } from "./ISlaMapping";
import type { ISlaPolicyAdministrationRecord } from "./ISlaPolicyAdministration";
import type { ISlaProjectionCalendar } from "./ITicketSla";

export const SLA_COMMAND_ROLES = ["SlaAdmin", "TeamLead", "SupportEngineer"] as const;
export type SlaCommandRole = (typeof SLA_COMMAND_ROLES)[number];

export interface ISlaCommandActor {
  id: string;
  displayName: string;
  role: SlaCommandRole;
}

export const SLA_TICKET_WORKFLOW_STATUSES = [
  "InProgress",
  "WaitingCustomer",
  "WaitingVendor",
  "InternalBlocker",
  "ApprovedHold",
  "Resolved",
  "Closed",
  "Cancelled",
] as const;
export type SlaTicketWorkflowStatus = (typeof SLA_TICKET_WORKFLOW_STATUSES)[number];

export const SLA_PAUSE_REQUEST_STATES = [
  "PendingApproval",
  "Approved",
  "Rejected",
  "Resumed",
] as const;
export type SlaPauseRequestState = (typeof SLA_PAUSE_REQUEST_STATES)[number];

export interface ISlaPauseRecord {
  requestKey: string;
  status: SlaPauseRequestState;
  ticketStatus: Extract<SlaTicketWorkflowStatus, "WaitingCustomer" | "WaitingVendor" | "InternalBlocker" | "ApprovedHold">;
  reason: string;
  requestedBy: ISlaCommandActor;
  requestedAt: Date;
  decidedBy?: ISlaCommandActor;
  decidedAt?: Date;
  decisionNote?: string;
  pausedAt?: Date;
  resumedBy?: ISlaCommandActor;
  resumedAt?: Date;
}

export interface IRequestSlaPauseInput {
  ticketStatus: SlaTicketWorkflowStatus;
  reason: string;
  actor: ISlaCommandActor;
  occurredAt: Date;
}

export interface IDecideSlaPauseInput {
  actor: ISlaCommandActor;
  occurredAt: Date;
  note?: string;
}

export interface IResumeSlaInput {
  ticketStatus: SlaTicketWorkflowStatus;
  actor: ISlaCommandActor;
  occurredAt: Date;
  calendar?: ISlaProjectionCalendar;
}

export interface IRecalculateTicketSlaInput {
  ticketStatus: SlaTicketWorkflowStatus;
  reason: string;
  actor: ISlaCommandActor;
  occurredAt: Date;
  policies: readonly ISlaPolicyAdministrationRecord[];
  mappings: readonly ISlaProjectSlaMapping[];
  projectionCalendar?: ISlaProjectionCalendar;
  businessCalendar?: IBusinessCalendar;
  warningPercent?: number;
  riskPercent?: number;
}

export interface ISlaRecalculationAudit {
  reason: string;
  actor: ISlaCommandActor;
  occurredAt: Date;
  beforePolicyId: number;
  beforePolicyCode: string;
  beforePolicyRevisionLabel?: string;
  /** @deprecated Compatibility projection for existing audit consumers. */
  beforePolicyVersion: number;
  afterPolicyId: number;
  afterPolicyCode: string;
  afterPolicyRevisionLabel?: string;
  /** @deprecated Compatibility projection for existing audit consumers. */
  afterPolicyVersion: number;
}
