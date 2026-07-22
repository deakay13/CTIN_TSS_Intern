import type { SlaState } from "@features/supportCore";

import type { TicketSlaTarget } from "./ITicketSla";

export interface ISlaAlert {
  key: string;
  ticketId: number;
  target: TicketSlaTarget;
  state: Extract<SlaState, "Warning" | "AtRisk" | "Breached">;
  policyVersion: number;
  occurredAt: Date;
}

export interface ISlaAlertRepository {
  getAll(): Promise<readonly ISlaAlert[]>;
  appendIfAbsent(alert: ISlaAlert): Promise<boolean>;
}
