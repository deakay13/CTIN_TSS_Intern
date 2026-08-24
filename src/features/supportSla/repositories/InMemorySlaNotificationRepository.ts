import type {
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
} from "../models/ISlaNotification";

export default class InMemorySlaNotificationRepository implements ISlaNotificationRepository {
  private readonly records = new Map<string, ISlaNotificationOutboxRecord>();
  private nextId = 1;

  public async appendIfAbsent(record: ISlaNotificationOutboxRecord): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }> {
    const existing = this.records.get(record.idempotencyKey);
    if (existing) return { record: this.clone(existing), created: false };
    const saved = this.clone({ ...record, id: record.id || this.nextId++, etag: record.etag || '"1"' });
    this.records.set(saved.idempotencyKey, saved);
    return { record: this.clone(saved), created: true };
  }

  public async getAll(): Promise<readonly ISlaNotificationOutboxRecord[]> {
    return Array.from(this.records.values())
      .map((record) => this.clone(record))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }

  public async getDue(asOf: Date, batchSize: number): Promise<readonly ISlaNotificationOutboxRecord[]> {
    if (!Number.isInteger(batchSize) || batchSize <= 0 || batchSize >= 5000) {
      throw new Error("Notification batch size must be an integer in [1, 4999].");
    }
    return Array.from(this.records.values())
      .filter((record) =>
        (record.status === "Pending" || record.status === "Failed" || record.status === "Processing") &&
        !!record.nextAttemptAt &&
        record.nextAttemptAt <= asOf)
      .sort((left, right) => left.nextAttemptAt!.getTime() - right.nextAttemptAt!.getTime())
      .slice(0, batchSize)
      .map((record) => this.clone(record));
  }

  public async getByIds(ids: readonly number[]): Promise<readonly ISlaNotificationOutboxRecord[]> {
    const requested = new Set(ids);
    return Array.from(this.records.values())
      .filter((record) => !!record.id && requested.has(record.id))
      .map((record) => this.clone(record));
  }

  public async claim(
    record: ISlaNotificationOutboxRecord,
    leaseUntil: Date,
  ): Promise<ISlaNotificationOutboxRecord | undefined> {
    const current = this.records.get(record.idempotencyKey);
    if (!current || current.status === "Sent" || current.status === "DeadLetter") return undefined;
    if (record.etag && current.etag && record.etag !== current.etag) return undefined;
    const nextVersion = Number((current.etag || '"0"').replace(/"/g, "")) + 1;
    const claimed = this.clone({
      ...current,
      etag: `"${nextVersion}"`,
      status: "Processing",
      nextAttemptAt: leaseUntil,
      updatedAt: new Date(),
    });
    this.records.set(claimed.idempotencyKey, claimed);
    return this.clone(claimed);
  }

  public async save(record: ISlaNotificationOutboxRecord): Promise<ISlaNotificationOutboxRecord> {
    if (!this.records.has(record.idempotencyKey)) throw new Error("Notification outbox record does not exist.");
    const saved = this.clone(record);
    this.records.set(saved.idempotencyKey, saved);
    return this.clone(saved);
  }

  private clone(record: ISlaNotificationOutboxRecord): ISlaNotificationOutboxRecord {
    return {
      ...record,
      recipients: record.recipients.slice(),
      nextAttemptAt: record.nextAttemptAt ? new Date(record.nextAttemptAt) : undefined,
      sentAt: record.sentAt ? new Date(record.sentAt) : undefined,
      createdAt: new Date(record.createdAt),
      updatedAt: new Date(record.updatedAt),
    };
  }
}
