import type { TicketSeverity } from "@features/supportCore";

import type {
  ITicketSlaEvent,
  TicketSlaLifecycleState,
} from "./ITicketSlaLifecycle";

export interface ISlaReportDataScope {
  /**
   * Undefined means unrestricted. An empty collection intentionally returns no
   * Ticket SLA data.
   */
  permittedProjectIds?: readonly number[];
}

export interface ISlaRiskQueueItem {
  ticketId: number;
  ticketCode: string;
  projectId: number;
  severity: TicketSeverity;
  state: TicketSlaLifecycleState;
  policyCode?: string;
  policyVersion?: number;
  nearestDueAt?: Date;
  remainingMinutes?: number;
}

export interface ISlaKpiSummary {
  total: number;
  onTrack: number;
  warning: number;
  atRisk: number;
  breached: number;
  met: number;
  paused: number;
  notConfigured: number;
}

export interface ISlaReportingReadModel {
  generatedAt: Date;
  kpis: ISlaKpiSummary;
  riskQueue: readonly ISlaRiskQueueItem[];
  recentEvents: readonly ITicketSlaEvent[];
}

export type SlaExportExecutionMode = "Inline" | "Background";

export interface ISlaExportPlan {
  rowCount: number;
  requiresConfirmation: true;
  executionMode: SlaExportExecutionMode;
}
