import type {
  IRmaEmployeeDirectoryPort,
  IRmaNotificationPort,
  IRmaRecipientPort,
  IRmaTicketPort,
} from "../contracts/IRmaIntegrationPorts";
import type { IRmaEvent } from "../domain/RmaTypes";
import { formatRmaActivitySummary } from "../domain/RmaActivitySummary";
import type { IRmaPostCommitEffects } from "./RmaCaseService";
import { rmaDiagnosticWarn } from "./rmaDiagnostics";

export interface IRmaPostCommitResult {
  readonly warnings: readonly string[];
  readonly notificationIds: readonly number[];
}

export class RmaPostCommitEffects implements IRmaPostCommitEffects {
  private readonly warningsByCase = new Map<number, Map<string, readonly string[]>>();

  public constructor(
    private readonly tickets: IRmaTicketPort,
    private readonly notifications: IRmaNotificationPort,
    private readonly recipients: IRmaRecipientPort,
    private readonly employees: IRmaEmployeeDirectoryPort,
  ) {}

  public getWarnings(rmaCaseId: number): readonly string[] {
    const operations = this.warningsByCase.get(rmaCaseId);
    return Array.from(new Set(operations ? ([] as string[]).concat(...Array.from(operations.values())) : []));
  }

  public async run(input: Parameters<IRmaPostCommitEffects["run"]>[0]): Promise<IRmaPostCommitResult> {
    const warnings: string[] = [];
    const notificationIds: number[] = [];
    if (input.event.persistenceState !== "Completed") {
      return this.recordResult(input, { warnings: ["RMA_EVENT_NOT_COMPLETED"], notificationIds });
    }

    const activity = (async (): Promise<void> => {
      try {
        await this.tickets.appendActivity({
          ticketId: input.rmaCase.ticketId,
          rmaCaseId: input.rmaCase.id,
          rmaCode: input.rmaCase.code,
          activityType: input.event.eventType,
          actorEmail: input.event.actorEmailSnapshot,
          actorDisplayName: input.event.actorDisplayNameSnapshot,
          occurredAt: input.event.occurredAt,
          summary: formatRmaActivitySummary({
            code: input.rmaCase.code,
            eventType: input.event.eventType,
            status: input.event.statusAfter || input.rmaCase.status,
          }),
          idempotencyKey: `RMA:${input.rmaCase.id}:${input.event.operationKey}:TICKET`,
        });
      } catch (error) {
        warnings.push("RMA_TICKET_ACTIVITY_FAILED");
        this.logFailure(input, "ticket-activity", error);
      }
    })();

    const notification = (async (): Promise<void> => {
      const recipientEmails = await this.resolveRecipients(input, warnings);
      const ids = await Promise.all(recipientEmails.map(async (email): Promise<number | undefined> => {
        try {
          const normalized = email.trim().toLowerCase();
          const result = await this.notifications.enqueue({
            idempotencyKey: `RMA:${input.rmaCase.id}:${input.event.operationKey}:NOTIFY:${normalized}`,
            type: input.event.eventType,
            rmaCaseId: input.rmaCase.id,
            ticketId: input.rmaCase.ticketId,
            recipientEmails: [normalized],
            variables: {
              projectId: input.rmaCase.projectId,
              rmaCode: input.rmaCase.code,
              eventType: input.event.eventType,
              status: input.event.statusAfter || input.rmaCase.status,
            },
          });
          return result.id;
        } catch (error) {
          warnings.push("RMA_NOTIFICATION_ENQUEUE_FAILED");
          this.logFailure(input, "notification-enqueue", error);
          return undefined;
        }
      }));
      notificationIds.push(...ids.filter((id): id is number => id !== undefined));

      if (notificationIds.length) {
        try {
          const dispatch = await this.notifications.dispatch(notificationIds);
          if (dispatch.failed > 0) {
            warnings.push("RMA_NOTIFICATION_DISPATCH_FAILED");
            this.logFailure(input, "notification-dispatch");
          }
        } catch (error) {
          warnings.push("RMA_NOTIFICATION_DISPATCH_FAILED");
          this.logFailure(input, "notification-dispatch", error);
        }
      }
    })();

    await Promise.all([activity, notification]);
    return this.recordResult(input, { warnings: Array.from(new Set(warnings)), notificationIds });
  }

  private async resolveRecipients(
    input: Parameters<IRmaPostCommitEffects["run"]>[0],
    warnings: string[],
  ): Promise<readonly string[]> {
    const eventType = input.event.eventType;
    if (["Created", "GoodDeviceReceived", "OwnerChanged", "VendorRejected", "OperationFailed"].indexOf(eventType) < 0) {
      return [];
    }
    let oldOwnerEmail: string | undefined;
    if (eventType === "OwnerChanged" && input.previousOwnerId) {
      try { oldOwnerEmail = (await this.employees.getById(input.previousOwnerId))?.email; }
      catch (error) {
        warnings.push("RMA_OLD_OWNER_RESOLUTION_FAILED");
        this.logFailure(input, "old-owner-resolution", error);
      }
    }
    let resolved: Awaited<ReturnType<IRmaRecipientPort["resolve"]>>;
    try {
      resolved = await this.recipients.resolve({
        ownerEmail: input.rmaCase.ownerEmail,
        oldOwnerEmail,
        actorEmail: input.actor.email,
        resource: {
          ticketId: input.rmaCase.ticketId,
          customerId: input.rmaCase.customerId,
          projectId: input.rmaCase.projectId,
          ownerId: input.rmaCase.ownerId,
        },
      });
    } catch (error) {
      warnings.push("RMA_RECIPIENT_RESOLUTION_FAILED");
      this.logFailure(input, "recipient-resolution", error);
      return [];
    }

    const selected = eventType === "OwnerChanged"
      ? resolved.oldOwnerEmails.concat(resolved.ownerEmails)
      : eventType === "VendorRejected"
        ? resolved.ownerEmails.concat(resolved.teamLeadEmails)
        : eventType === "OperationFailed"
          ? resolved.ownerEmails.concat(resolved.actorEmails)
          : resolved.ownerEmails;
    const seen = new Set<string>();
    return selected.map((email) => email.trim().toLowerCase()).filter((email) => {
      if (!email || seen.has(email)) return false;
      seen.add(email);
      return true;
    });
  }

  private recordResult(input: Parameters<IRmaPostCommitEffects["run"]>[0], result: IRmaPostCommitResult): IRmaPostCommitResult {
    const operations = this.warningsByCase.get(input.rmaCase.id) || new Map<string, readonly string[]>();
    if (result.warnings.length) operations.set(input.event.operationKey, result.warnings);
    else operations.delete(input.event.operationKey);
    if (operations.size) this.warningsByCase.set(input.rmaCase.id, operations);
    else this.warningsByCase.delete(input.rmaCase.id);
    return result;
  }

  private logFailure(input: Parameters<IRmaPostCommitEffects["run"]>[0], stage: string, error?: unknown): void {
    rmaDiagnosticWarn("RMA_POST_COMMIT_FAILED", {
      rmaCaseId: input.rmaCase.id, ticketId: input.rmaCase.ticketId,
      eventId: input.event.id, operationKey: input.event.operationKey, stage,
    }, error);
  }
}
