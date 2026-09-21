export type ReportTicketStatus =
  | "New"
  | "Triage"
  | "Assigned"
  | "In Progress"
  | "Waiting"
  | "Resolved"
  | "Pending Approval"
  | "Closed"
  | "Cancelled"
  | "Soft Deleted";

export type ReportSlaStatus = "Not Started" | "On Track" | "At Risk" | "Breached" | "Met";

export type ReportTicketType = "Incident" | "Software" | "Service Request";
export type ReportScopeResolutionState = "Matched" | "NeedsReview" | "OutOfScope" | "Corrected";

export interface IReportTicketFact {
  readonly id: number;
  readonly ticketCode: string;
  readonly subject?: string;
  readonly priority?: string;
  readonly requesterName?: string;
  readonly requesterEmail?: string;
  readonly createdAt: string;
  readonly firstResponseAt?: string;
  readonly resolvedAt?: string;
  readonly closedAt?: string;
  readonly resolution?: string;
  readonly currentStatus: ReportTicketStatus;
  readonly customerId?: number;
  readonly customerCode?: string;
  readonly customerName?: string;
  readonly projectId?: number;
  readonly projectCode?: string;
  readonly projectName?: string;
  readonly serialNumber?: string;
  readonly scopeResolutionState?: ReportScopeResolutionState;
  readonly assignedTeamId?: number;
  readonly ticketType: ReportTicketType;
  readonly severityCode: string;
  readonly severityLevel?: number;
  readonly primaryAssigneeId?: number;
  readonly primaryAssigneeEmail?: string;
}

export interface IReportTicketSlaFact {
  readonly id: number;
  readonly ticketId: number;
  readonly currentStatus: ReportSlaStatus;
  readonly resolutionDueAt?: string;
}

export interface IReportStatusActivityFact {
  readonly id: number;
  readonly ticketId: number;
  readonly occurredAt: string;
  readonly previousStatus: ReportTicketStatus;
  readonly newStatus: ReportTicketStatus;
}

export interface IReportSlaEventFact {
  readonly id: number;
  readonly ticketId: number;
  readonly occurredAt: string;
  readonly eventType: "START" | "WARN" | "PAUSE" | "RESUME" | "BREACH" | "MET";
}
