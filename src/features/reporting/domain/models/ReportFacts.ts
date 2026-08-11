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

export type ReportTicketType = "Incident" | "Service Request";

export interface IReportTicketFact {
  readonly id: number;
  readonly ticketCode: string;
  readonly createdAt: string;
  readonly resolvedAt?: string;
  readonly closedAt?: string;
  readonly currentStatus: ReportTicketStatus;
  readonly customerId: number;
  readonly projectId: number;
  readonly assignedTeamId?: number;
  readonly ticketType: ReportTicketType;
  readonly severityCode: string;
  readonly primaryAssigneeId?: number;
  readonly primaryAssigneeEmail?: string;
}

export interface IReportTicketSlaFact {
  readonly id: number;
  readonly ticketId: number;
  readonly currentStatus: ReportSlaStatus;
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
