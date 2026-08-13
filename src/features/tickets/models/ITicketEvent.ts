import type { IActorRef, TicketEventType } from "@features/supportCore";
import type { ISharePointAttachment } from "@core/models";
import type { IWorklogLink, TicketActivityPersistenceState } from "../contracts/ITicketContracts";

export interface ITicketEvent {
  id?: number;
  ticketId: number;
  type: TicketEventType;
  actor: IActorRef;
  occurredAt: Date;
  changes: Readonly<Record<string, unknown>>;
  activityType?: string;
  links?: readonly IWorklogLink[];
  attachments?: readonly ISharePointAttachment[];
  persistenceState?: TicketActivityPersistenceState;
  correctionOfActivityId?: number;
  correctionReason?: string;
}
