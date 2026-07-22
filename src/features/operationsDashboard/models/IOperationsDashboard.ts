import type {
  SlaState,
  SupportRegion,
  TicketSeverity,
  TicketStatus,
} from "@features/supportCore";

export interface IOperationsTicketSummary {
  id: number;
  region: SupportRegion;
  severity: TicketSeverity;
  status: TicketStatus;
  slaState: SlaState;
  assigneeEmail?: string;
}

export interface IAssigneeWorkload {
  assigneeEmail: string;
  ticketCount: number;
}

export interface IOperationsMetrics {
  totalTicketCount: number;
  activeTicketCount: number;
  atRiskTicketCount: number;
  breachedTicketCount: number;
  criticalTicketCount: number;
  majorTicketCount: number;
  workloadByAssignee: readonly IAssigneeWorkload[];
}
