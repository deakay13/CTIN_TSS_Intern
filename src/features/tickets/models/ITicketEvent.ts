import type { IActorRef, TicketEventType } from "@features/supportCore";

export interface ITicketEvent {
  ticketId: number;
  type: TicketEventType;
  actor: IActorRef;
  occurredAt: Date;
  changes: Readonly<Record<string, unknown>>;
}
