import {
  canAccessTicketScope,
  type ISupportAccess,
} from "@features/supportAccess";
import type {
  ITicket,
  ITicketEvent,
  ITicketEventRepository,
  ITicketNumberRepository,
  ITicketRepository,
} from "@features/tickets";
import type { ITicketDetailDataSource } from "@features/tickets/viewmodels/useTicketDetailVM";
import type {
  ITicketQueueDataSource,
  ITicketQueueItem,
} from "@features/tickets/viewmodels/useTicketListVM";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";
import {
  fromStoredEvent,
  fromStoredTicket,
  toStoredEvent,
  toStoredTicket,
  type IMockTicketState,
  type IStoredMockTicket,
  type IStoredMockTicketEvent,
} from "./MockTicketState";

export type ICreateMockTicketInput = Omit<ITicketQueueItem, "id">;

export interface IMockTicketSeed {
  tickets: readonly ITicketQueueItem[];
  events: readonly ITicketEvent[];
}

const STORAGE_KEY = "ctin-tss:mock-tickets:v1";
const memoryStorage = new Map<string, string>();
const storedTicketRecords = require("./data/tickets.json") as readonly IStoredMockTicket[];
const storedEventRecords = require("./data/ticketEvents.json") as readonly IStoredMockTicketEvent[];

const getDefaultStorage = (): IKeyValueStore => {
  if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
  return {
    get: (key) => window.localStorage.getItem(key) || undefined,
    set: (key, value) => window.localStorage.setItem(key, value),
  };
};

const getDefaultSeed = (): IMockTicketSeed => ({
  tickets: storedTicketRecords.map(fromStoredTicket),
  events: storedEventRecords.map(fromStoredEvent),
});

export default class MockTicketDataSource
  implements
    ITicketQueueDataSource,
    ITicketDetailDataSource,
    ITicketRepository,
    ITicketEventRepository,
    ITicketNumberRepository
{
  private readonly store: MockJsonStore<IMockTicketState>;

  public constructor(
    storage: IKeyValueStore = getDefaultStorage(),
    seed: IMockTicketSeed = getDefaultSeed(),
  ) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => {
      const tickets = seed.tickets.map(toStoredTicket);
      return {
        schemaVersion: 1,
        nextTicketId: tickets.reduce((highest, ticket) => Math.max(highest, ticket.id), 0) + 1,
        tickets,
        events: seed.events.map(toStoredEvent),
      };
    });
  }

  public async loadQueue(access?: unknown): Promise<readonly ITicketQueueItem[]> {
    const legacyAccess = access as ISupportAccess | undefined;
    if (!legacyAccess) return [];
    return this.readState().tickets
      .map(fromStoredTicket)
      .filter((ticket) => this.canLoad(legacyAccess, ticket));
  }

  public async loadTicket(
    ticketId: number,
    access?: ISupportAccess,
  ): Promise<ITicket | undefined> {
    if (!access) return undefined;
    const ticket = await this.getById(ticketId);
    return ticket && this.canLoad(access, ticket) ? ticket : undefined;
  }

  public async loadEvents(
    ticketId: number,
    access?: ISupportAccess,
  ): Promise<readonly ITicketEvent[]> {
    if (!access || !(await this.loadTicket(ticketId, access))) return [];
    return this.readState().events
      .filter((event) => event.ticketId === ticketId)
      .map(fromStoredEvent)
      .sort((left, right) => left.occurredAt.getTime() - right.occurredAt.getTime());
  }

  public forAccess(access: ISupportAccess): ITicketDetailDataSource {
    return {
      loadTicket: (ticketId) => this.loadTicket(ticketId, access),
      loadEvents: (ticketId) => this.loadEvents(ticketId, access),
    };
  }

  public async getById(id: number): Promise<ITicketQueueItem | undefined> {
    const ticket = this.readState().tickets.find((item) => item.id === id);
    return ticket ? fromStoredTicket(ticket) : undefined;
  }

  public async exists(ticketNumber: string): Promise<boolean> {
    return this.readState().tickets.some((ticket) => ticket.ticketNumber === ticketNumber);
  }

  public async create(input: ICreateMockTicketInput): Promise<ITicketQueueItem> {
    const state = this.readState();
    if (state.tickets.some((ticket) => ticket.ticketNumber === input.ticketNumber)) {
      throw new Error(`Ticket number '${input.ticketNumber}' already exists.`);
    }
    const created: ITicketQueueItem = { ...input, id: state.nextTicketId++ };
    state.tickets.push(toStoredTicket(created));
    this.store.write(state);
    return fromStoredTicket(toStoredTicket(created));
  }

  public async update(id: number, changes: Partial<ITicket>): Promise<ITicketQueueItem> {
    const state = this.readState();
    const index = state.tickets.findIndex((ticket) => ticket.id === id);
    if (index < 0) throw new Error(`Ticket #${id} was not found.`);
    const updated: ITicketQueueItem = {
      ...fromStoredTicket(state.tickets[index]),
      ...changes,
      id,
    };
    state.tickets[index] = toStoredTicket(updated);
    this.store.write(state);
    return fromStoredTicket(state.tickets[index]);
  }

  public async append(event: ITicketEvent): Promise<void> {
    const state = this.readState();
    if (!state.tickets.some((ticket) => ticket.id === event.ticketId)) {
      throw new Error(`Ticket #${event.ticketId} was not found.`);
    }
    state.events.push(toStoredEvent(event));
    this.store.write(state);
  }

  private canLoad(access: ISupportAccess, ticket: ITicket): boolean {
    return canAccessTicketScope(access, ticket.region, ticket.supportProjectId);
  }

  private readState(): IMockTicketState {
    const state = this.store.read();
    if (
      state.schemaVersion !== 1 ||
      !Number.isInteger(state.nextTicketId) ||
      !Array.isArray(state.tickets) ||
      !Array.isArray(state.events)
    ) {
      throw new Error("Mock ticket storage is invalid.");
    }
    return state;
  }
}
