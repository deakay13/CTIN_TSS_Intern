import type { ISupportAccess } from "@features/supportAccess";
import type { TicketStatus } from "@features/supportCore";

import type { ITicketTriageCommand } from "./ITicketTriage";

export interface ITicketCommands {
  triage(input: ITicketTriageCommand): Promise<void>;
  assign(input: { ticketId: number; actor: ISupportAccess; assigneeEmail: string }): Promise<void>;
  changeStatus(input: { ticketId: number; actor: ISupportAccess; status: TicketStatus }): Promise<void>;
  resolve(input: { ticketId: number; actor: ISupportAccess; rootCause?: string; workaround?: string; resolution: string }): Promise<void>;
  close(input: { ticketId: number; actor: ISupportAccess; rootCause: string; workaround: string; resolution: string }): Promise<void>;
}
