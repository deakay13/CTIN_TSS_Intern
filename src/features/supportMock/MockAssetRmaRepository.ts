import type { IAssetRmaCase, IAssetRmaEvent } from "@features/assets/models/IAssetRmaCase";
import type {
  IAssetRmaRepository,
  IAssetRmaTimelineRepository,
} from "@features/assets/services/RmaWorkflowService";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface IStoredRmaCase extends Omit<IAssetRmaCase, "openedAt"> { openedAt: string; }
interface IStoredRmaEvent extends Omit<IAssetRmaEvent, "occurredAt"> { occurredAt: string; }
interface IAssetRmaState {
  schemaVersion: 1;
  nextCaseId: number;
  nextEventId: number;
  cases: IStoredRmaCase[];
  events: IStoredRmaEvent[];
}

export interface IMockAssetRmaSeed {
  cases: readonly IAssetRmaCase[];
  events: readonly IAssetRmaEvent[];
}

const STORAGE_KEY = "ctin-tss:mock-asset-rma:v1";
const rawSeed = require("./data/assetRmaCases.json") as {
  cases: readonly IStoredRmaCase[];
  events: readonly IStoredRmaEvent[];
};
const memoryStorage = new Map<string, string>();

const getDefaultStorage = (): IKeyValueStore => {
  if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
  return { get: (key) => window.localStorage.getItem(key) || undefined, set: (key, value) => window.localStorage.setItem(key, value) };
};
const toStoredCase = (item: IAssetRmaCase): IStoredRmaCase => ({ ...item, openedAt: (item.openedAt instanceof Date ? item.openedAt : new Date(item.openedAt || Date.now())).toISOString() });
const fromStoredCase = (item: IStoredRmaCase): IAssetRmaCase => ({ ...item, openedAt: new Date(item.openedAt) });
const toStoredEvent = (item: IAssetRmaEvent): IStoredRmaEvent => ({ ...item, actor: { ...item.actor }, occurredAt: item.occurredAt.toISOString() });
const fromStoredEvent = (item: IStoredRmaEvent): IAssetRmaEvent => ({ ...item, actor: { ...item.actor }, occurredAt: new Date(item.occurredAt) });
const defaultSeed = (): IMockAssetRmaSeed => ({ cases: rawSeed.cases.map(fromStoredCase), events: rawSeed.events.map(fromStoredEvent) });

export default class MockAssetRmaRepository implements IAssetRmaRepository, IAssetRmaTimelineRepository {
  private readonly store: MockJsonStore<IAssetRmaState>;

  public constructor(storage: IKeyValueStore = getDefaultStorage(), seed: IMockAssetRmaSeed = defaultSeed()) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => ({
      schemaVersion: 1,
      nextCaseId: seed.cases.reduce((highest, item) => Math.max(highest, item.id), 0) + 1,
      nextEventId: seed.events.reduce((highest, item) => Math.max(highest, item.id), 0) + 1,
      cases: seed.cases.map(toStoredCase),
      events: seed.events.map(toStoredEvent),
    }));
  }

  public async getAll(): Promise<readonly IAssetRmaCase[]> { return this.readState().cases.map(fromStoredCase); }
  public async getAllCases(): Promise<IAssetRmaCase[]> {
    return Array.from(await this.getAll());
  }

  public async getById(id: number): Promise<IAssetRmaCase | undefined> {
    const item = this.readState().cases.find((entry) => entry.id === id);
    return item ? fromStoredCase(item) : undefined;
  }
  public async getByTicketId(ticketId: number): Promise<readonly IAssetRmaCase[]> {
    return (await this.getAll()).filter((item) => item.ticketId === ticketId);
  }
  public async create(input: Omit<IAssetRmaCase, "id">): Promise<IAssetRmaCase> {
    const state = this.readState();
    const created = { ...input, id: state.nextCaseId++ };
    state.cases.push(toStoredCase(created));
    this.store.write(state);
    return fromStoredCase(toStoredCase(created));
  }
  public async update(id: number, changes: Partial<IAssetRmaCase>): Promise<IAssetRmaCase> {
    const state = this.readState();
    const index = state.cases.findIndex((item) => item.id === id);
    if (index < 0) throw new Error(`Asset RMA case #${id} was not found.`);
    const updated = { ...fromStoredCase(state.cases[index]), ...changes, id };
    state.cases[index] = toStoredCase(updated);
    this.store.write(state);
    return fromStoredCase(state.cases[index]);
  }
  public async getEvents(rmaCaseId: number): Promise<readonly IAssetRmaEvent[]> {
    return this.readState().events.filter((item) => item.rmaCaseId === rmaCaseId).map(fromStoredEvent)
      .sort((left, right) => left.occurredAt.getTime() - right.occurredAt.getTime());
  }
  public async append(event: Omit<IAssetRmaEvent, "id">): Promise<void> {
    const state = this.readState();
    if (!state.cases.some((item) => item.id === event.rmaCaseId)) throw new Error(`Asset RMA case #${event.rmaCaseId} was not found.`);
    state.events.push(toStoredEvent({ ...event, id: state.nextEventId++ }));
    this.store.write(state);
  }
  private readState(): IAssetRmaState {
    const state = this.store.read();
    if (state.schemaVersion !== 1 || !Number.isInteger(state.nextCaseId) || !Number.isInteger(state.nextEventId) || !Array.isArray(state.cases) || !Array.isArray(state.events)) throw new Error("Mock asset RMA storage is invalid.");
    return state;
  }
}
