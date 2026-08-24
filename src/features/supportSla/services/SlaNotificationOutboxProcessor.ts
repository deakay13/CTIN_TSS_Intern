import type {
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
  ISlaNotificationDispatchResult,
} from "../models/ISlaNotification";
import SlaNotificationAutomationService from "./SlaNotificationAutomationService";

const DELIVERY_LEASE_MINUTES = 10;

/** Delivery boundary implemented by Power Automate/Azure Function. */
export interface ISlaNotificationTransport {
  send(record: ISlaNotificationOutboxRecord): Promise<void>;
}

/**
 * Processes the durable SLA outbox. The repository remains the source of
 * truth; this service deliberately does not use a browser timer. A scheduled
 * worker can invoke `dispatchDue` in batches and hand the same idempotency key
 * to its transport, while retries/dead-letter transitions are persisted back
 * to TSS_NotificationLogs.
 */
export default class SlaNotificationOutboxProcessor {
  public constructor(
    private readonly automation = new SlaNotificationAutomationService(),
  ) {}

  public async dispatchDue(
    repository: ISlaNotificationRepository,
    transport: ISlaNotificationTransport,
    asOf: Date,
    batchSize = 100,
  ): Promise<ISlaNotificationDispatchResult> {
    if (Number.isNaN(asOf.getTime())) throw new Error("Notification dispatch time is invalid.");
    if (!Number.isInteger(batchSize) || batchSize <= 0 || batchSize >= 5000) {
      throw new Error("Notification batch size must be an integer in [1, 4999].");
    }
    const due = await repository.getDue(asOf, batchSize);
    return this.dispatchRecords(repository, transport, due, asOf);
  }

  public async dispatchByIds(
    repository: ISlaNotificationRepository,
    transport: ISlaNotificationTransport,
    ids: readonly number[],
    asOf: Date,
  ): Promise<ISlaNotificationDispatchResult> {
    if (Number.isNaN(asOf.getTime())) throw new Error("Notification dispatch time is invalid.");
    const records = (await repository.getByIds(ids)).filter((record) =>
      (record.status === "Pending" || record.status === "Failed" || record.status === "Processing") &&
      !!record.nextAttemptAt && record.nextAttemptAt <= asOf);
    return this.dispatchRecords(repository, transport, records, asOf);
  }

  private async dispatchRecords(
    repository: ISlaNotificationRepository,
    transport: ISlaNotificationTransport,
    records: readonly ISlaNotificationOutboxRecord[],
    asOf: Date,
  ): Promise<ISlaNotificationDispatchResult> {
    const result: ISlaNotificationDispatchResult = {
      attempted: 0,
      sent: 0,
      failed: 0,
      deadLettered: 0,
    };
    for (const record of records) {
      if (record.status === "Sent" || record.status === "DeadLetter") continue;
      const leaseUntil = new Date(asOf.getTime() + DELIVERY_LEASE_MINUTES * 60 * 1000);
      const claimed = await repository.claim(record, leaseUntil);
      if (!claimed) continue;
      result.attempted += 1;
      try {
        await transport.send(claimed);
        await repository.save(this.automation.markSent(claimed, asOf));
        result.sent += 1;
      } catch (caught) {
        const failed = this.automation.markFailed(
          claimed,
          caught instanceof Error ? caught.message : "Notification delivery failed",
          asOf,
        );
        await repository.save(failed);
        result.failed += 1;
        if (failed.status === "DeadLetter") result.deadLettered += 1;
      }
    }
    return result;
  }
}
