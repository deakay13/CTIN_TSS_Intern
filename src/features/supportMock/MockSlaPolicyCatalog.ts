import type { ISlaPolicy } from "@features/supportCatalog";
import type {
  INewSlaPolicyVersion,
  ISlaPolicyCatalog,
} from "@features/supportSla";
import type { TicketSeverity } from "@features/supportCore";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface IMockSlaPolicyState {
  nextPolicyId: number;
  policies: ISlaPolicy[];
}

const STORAGE_KEY = "ctin-tss:mock-sla-policies:v1";

const clonePolicy = (policy: ISlaPolicy): ISlaPolicy => ({ ...policy });

export default class MockSlaPolicyCatalog implements ISlaPolicyCatalog {
  private readonly store: MockJsonStore<IMockSlaPolicyState>;
  private readonly listeners = new Set<() => void>();

  public constructor(
    storage: IKeyValueStore,
    seedPolicies: readonly ISlaPolicy[],
  ) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => {
      const policies = seedPolicies.map(clonePolicy);
      return {
        policies,
        nextPolicyId: policies.reduce((highestId, policy) => Math.max(highestId, policy.id), 0) + 1,
      };
    });
  }

  public async getAll(): Promise<readonly ISlaPolicy[]> {
    return this.readState().policies.map(clonePolicy);
  }

  public async getById(id: number): Promise<ISlaPolicy | undefined> {
    const policy = this.readState().policies.find((item) => item.id === id);
    return policy ? clonePolicy(policy) : undefined;
  }

  public async findActiveByProjectAndSeverity(
    supportProjectId: number,
    severity: TicketSeverity,
  ): Promise<ISlaPolicy | undefined> {
    const policy = this.readState().policies.find((item) =>
      item.isActive && item.supportProjectId === supportProjectId && item.severity === severity,
    );
    return policy ? clonePolicy(policy) : undefined;
  }

  public async publish(
    policy: INewSlaPolicyVersion,
    replacedPolicyId?: number,
  ): Promise<ISlaPolicy> {
    const state = this.readState();
    if (replacedPolicyId !== undefined) {
      const predecessor = state.policies.find((item) => item.id === replacedPolicyId);
      if (!predecessor) throw new Error(`SLA policy #${replacedPolicyId} was not found.`);
      predecessor.isActive = false;
    }

    const published: ISlaPolicy = { ...policy, id: state.nextPolicyId++ };
    state.policies.push(published);
    this.writeState(state);
    return clonePolicy(published);
  }

  public async retire(id: number): Promise<ISlaPolicy> {
    const state = this.readState();
    const policy = state.policies.find((item) => item.id === id);
    if (!policy) throw new Error(`SLA policy #${id} was not found.`);
    policy.isActive = false;
    this.writeState(state);
    return clonePolicy(policy);
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private readState(): IMockSlaPolicyState {
    const state = this.store.read();
    if (!Array.isArray(state.policies) || !Number.isInteger(state.nextPolicyId)) {
      throw new Error("Mock SLA policy storage is invalid.");
    }
    return state;
  }

  private writeState(state: IMockSlaPolicyState): void {
    this.store.write(state);
    this.listeners.forEach((listener) => listener());
  }

}
