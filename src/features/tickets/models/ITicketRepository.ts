import type { ITicket } from "./ITicket";
import type { ITicketEvent } from "./ITicketEvent";

export interface ITicketRepository {
  getById(id: number): Promise<ITicket | undefined>;
  update(id: number, changes: Partial<ITicket>): Promise<ITicket>;
}

export interface ITicketEventRepository {
  append(event: ITicketEvent): Promise<void>;
}
