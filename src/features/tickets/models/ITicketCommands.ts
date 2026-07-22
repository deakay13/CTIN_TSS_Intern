import type { ISupportAccess } from "@features/supportAccess";
import type { TicketSeverity, TicketStatus } from "@features/supportCore";

export interface ITicketCommands {
  triage(input: {
    ticketId: number;
    actor: ISupportAccess;
    severity: TicketSeverity;
    supportProjectId: number;
    assetId?: number;
  }): Promise<void>;
  assign(input: { ticketId: number; actor: ISupportAccess; assigneeEmail: string }): Promise<void>;
  changeStatus(input: { ticketId: number; actor: ISupportAccess; status: TicketStatus }): Promise<void>;
  resolve(input: { ticketId: number; actor: ISupportAccess; resolutionSummary: string }): Promise<void>;
  close(input: { ticketId: number; actor: ISupportAccess; closureEvidence: string }): Promise<void>;
}
