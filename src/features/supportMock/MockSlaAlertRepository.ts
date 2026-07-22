import type { ISlaAlert, ISlaAlertRepository } from "@features/supportSla";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface IStoredSlaAlert extends Omit<ISlaAlert, "occurredAt"> {
  occurredAt: string;
}

const STORAGE_KEY = "ctin-tss:mock-sla-alerts:v1";

const toStored = (alert: ISlaAlert): IStoredSlaAlert => ({
  ...alert,
  occurredAt: alert.occurredAt.toISOString(),
});

const fromStored = (alert: IStoredSlaAlert): ISlaAlert => ({
  ...alert,
  occurredAt: new Date(alert.occurredAt),
});

export default class MockSlaAlertRepository implements ISlaAlertRepository {
  private readonly store: MockJsonStore<IStoredSlaAlert[]>;

  public constructor(storage: IKeyValueStore) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => []);
  }

  public async getAll(): Promise<readonly ISlaAlert[]> {
    return this.store.read().map(fromStored);
  }

  public async appendIfAbsent(alert: ISlaAlert): Promise<boolean> {
    const alerts = this.store.read();
    if (alerts.some((item) => item.key === alert.key)) return false;
    alerts.push(toStored(alert));
    this.store.write(alerts);
    return true;
  }
}
