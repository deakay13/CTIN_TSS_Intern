import { canAccessTicketScope, type ISupportAccess } from "@features/supportAccess";
import type { ITicketEvent } from "@features/tickets";
import type { ITicketDetailDataSource } from "@features/tickets/viewmodels/useTicketDetailVM";
import type { ITicketQueueDataSource, ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";

interface IRawTicketEvent extends Omit<ITicketEvent, "occurredAt"> {
  occurredAt: string;
}

const ticketRecords = require("./data/tickets.json") as readonly ITicketQueueItem[];
const eventRecords = require("./data/ticketEvents.json") as readonly IRawTicketEvent[];

const cloneTicket = (ticket: ITicketQueueItem): ITicketQueueItem => ({ ...ticket });

const toTicketEvent = (event: IRawTicketEvent): ITicketEvent => ({
  ...event,
  actor: { ...event.actor },
  changes: { ...event.changes },
  occurredAt: new Date(event.occurredAt),
});

export default class MockTicketDataSource implements ITicketQueueDataSource, ITicketDetailDataSource {
  public async loadQueue(access: ISupportAccess): Promise<readonly ITicketQueueItem[]> {
    return ticketRecords
      .filter((ticket) => canAccessTicketScope(access, ticket.region, ticket.supportProjectId))
      .map(cloneTicket);
  }

  public async loadTicket(ticketId: number) {
    const ticket = ticketRecords.find((record) => record.id === ticketId);
    return ticket ? cloneTicket(ticket) : undefined;
  }

  public async loadEvents(ticketId: number): Promise<readonly ITicketEvent[]> {
    return eventRecords
      .filter((event) => event.ticketId === ticketId)
      .map(toTicketEvent)
      .sort((left, right) => left.occurredAt.getTime() - right.occurredAt.getTime());
  }
}
