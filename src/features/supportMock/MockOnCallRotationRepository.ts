import type { IOnCallRotation } from "@features/onCall/models/IOnCallRotation";
import type { IOnCallRotationRepository } from "@features/onCall/services/OnCallRotationService";
import type { SupportRegion } from "@features/supportCore";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface IStoredOnCallRotation extends Omit<IOnCallRotation, "startsAt" | "endsAt"> {
  startsAt: string;
  endsAt: string;
}

interface IOnCallRotationState {
  schemaVersion: 1;
  nextRotationId: number;
  rotations: IStoredOnCallRotation[];
}

const STORAGE_KEY = "ctin-tss:mock-on-call:v1";
const defaultRotations = require("./data/onCallRotations.json") as readonly IStoredOnCallRotation[];
const memoryStorage = new Map<string, string>();

const getDefaultStorage = (): IKeyValueStore => {
  if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
  return {
    get: (key) => window.localStorage.getItem(key) || undefined,
    set: (key, value) => window.localStorage.setItem(key, value),
  };
};

const toStored = (rotation: IOnCallRotation): IStoredOnCallRotation => ({
  ...rotation,
  primary: { ...rotation.primary },
  backup: rotation.backup ? { ...rotation.backup } : undefined,
  startsAt: rotation.startsAt.toISOString(),
  endsAt: rotation.endsAt.toISOString(),
});

const fromStored = (rotation: IStoredOnCallRotation): IOnCallRotation => ({
  ...rotation,
  primary: { ...rotation.primary },
  backup: rotation.backup ? { ...rotation.backup } : undefined,
  startsAt: new Date(rotation.startsAt),
  endsAt: new Date(rotation.endsAt),
});

export default class MockOnCallRotationRepository implements IOnCallRotationRepository {
  private readonly store: MockJsonStore<IOnCallRotationState>;

  public constructor(
    storage: IKeyValueStore = getDefaultStorage(),
    seed: readonly IOnCallRotation[] = defaultRotations.map(fromStored),
  ) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => ({
      schemaVersion: 1,
      nextRotationId: seed.reduce((highest, rotation) => Math.max(highest, rotation.id), 0) + 1,
      rotations: seed.map(toStored),
    }));
  }

  public async getAll(): Promise<readonly IOnCallRotation[]> {
    return this.readState().rotations.map(fromStored);
  }

  public async getById(id: number): Promise<IOnCallRotation | undefined> {
    const rotation = this.readState().rotations.find((item) => item.id === id);
    return rotation ? fromStored(rotation) : undefined;
  }

  public async findCoverage(region: SupportRegion, occurredAt: Date): Promise<readonly IOnCallRotation[]> {
    return (await this.getAll()).filter((rotation) =>
      rotation.region === region && rotation.startsAt <= occurredAt && rotation.endsAt > occurredAt,
    );
  }

  public async create(input: Omit<IOnCallRotation, "id">): Promise<IOnCallRotation> {
    const state = this.readState();
    const created: IOnCallRotation = { ...input, id: state.nextRotationId++ };
    state.rotations.push(toStored(created));
    this.store.write(state);
    return fromStored(toStored(created));
  }

  public async replace(rotation: IOnCallRotation): Promise<IOnCallRotation> {
    const state = this.readState();
    const index = state.rotations.findIndex((item) => item.id === rotation.id);
    if (index < 0) throw new Error(`On-call rotation #${rotation.id} was not found.`);
    state.rotations[index] = toStored(rotation);
    this.store.write(state);
    return fromStored(state.rotations[index]);
  }

  private readState(): IOnCallRotationState {
    const state = this.store.read();
    if (state.schemaVersion !== 1 || !Number.isInteger(state.nextRotationId) || !Array.isArray(state.rotations)) {
      throw new Error("Mock on-call storage is invalid.");
    }
    return state;
  }
}
