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
  policyRevisionLabel?: string;
  /** @deprecated Compatibility projection for current report consumers. */
  policyVersion?: number;
  nearestDueAt?: Date;
  remainingMinutes?: number;
}

export interface ISlaKpiSummary {
  total: number;
  notStarted: number;
  onTrack: number;
  atRisk: number;
  breached: number;
  met: number;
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
