import type {
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
} from "../models/ISlaNotification";
import SlaNotificationAutomationService from "./SlaNotificationAutomationService";

/** Delivery boundary implemented by Power Automate/Azure Function. */
export interface ISlaNotificationTransport {
  send(record: ISlaNotificationOutboxRecord): Promise<void>;
}

export interface ISlaNotificationDispatchResult {
  attempted: number;
  sent: number;
  failed: number;
  deadLettered: number;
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
    const result: ISlaNotificationDispatchResult = {
      attempted: 0,
      sent: 0,
      failed: 0,
      deadLettered: 0,
    };
    for (const record of due) {
      if (record.status === "Sent" || record.status === "DeadLetter") continue;
      result.attempted += 1;
      try {
        await transport.send(record);
        await repository.save(this.automation.markSent(record, asOf));
        result.sent += 1;
      } catch (caught) {
        const failed = this.automation.markFailed(
          record,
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
