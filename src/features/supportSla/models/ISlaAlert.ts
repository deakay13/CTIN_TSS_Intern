import type { SlaState } from "@features/supportCore";

import type { TicketSlaTarget } from "./ITicketSla";

export interface ISlaAlert {
  key: string;
  ticketId: number;
  target: TicketSlaTarget;
  state: Extract<SlaState, "AtRisk" | "Breached">;
  policyRevisionLabel?: string;
  /** @deprecated Compatibility projection for current alert consumers. */
  policyVersion: number;
  occurredAt: Date;
}

export interface ISlaAlertRepository {
  getAll(): Promise<readonly ISlaAlert[]>;
  appendIfAbsent(alert: ISlaAlert): Promise<boolean>;
}
