import type { TicketSeverity } from "@features/supportCore";

export interface ISeverity {
  id: number;
  code: TicketSeverity;
  level: string;
}

export interface ISeverityRepository {
  list(): Promise<readonly ISeverity[]>;
}

