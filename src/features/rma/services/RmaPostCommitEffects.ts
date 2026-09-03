import type {
  IRmaEmployeeDirectoryPort,
  IRmaNotificationPort,
  IRmaRecipientPort,
  IRmaTicketPort,
} from "../contracts/IRmaIntegrationPorts";
import type { IRmaEvent } from "../domain/RmaTypes";
import { formatRmaActivitySummary } from "../domain/RmaActivitySummary";
import type { IRmaPostCommitEffects } from "./RmaCaseService";

export interface IRmaPostCommitResult {
  readonly warnings: readonly string[];
  readonly notificationIds: readonly number[];
}

export class RmaPostCommitEffects implements IRmaPostCommitEffects {
  public constructor(
    private readonly tickets: IRmaTicketPort,
    private readonly notifications: IRmaNotificationPort,
    private readonly recipients: IRmaRecipientPort,
    private readonly employees: IRmaEmployeeDirectoryPort,
  ) {}

  public async run(input: Parameters<IRmaPostCommitEffects["run"]>[0]): Promise<IRmaPostCommitResult> {
    const warnings: string[] = [];
    const notificationIds: number[] = [];
    if (input.event.persistenceState !== "Completed") {
      return { warnings: ["RMA_EVENT_NOT_COMPLETED"], notificationIds };
    }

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
    } catch {
      warnings.push("RMA_TICKET_ACTIVITY_FAILED");
    }

    const recipientEmails = await this.resolveRecipients(input, warnings);
    for (const email of recipientEmails) {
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
        notificationIds.push(result.id);
      } catch {
        warnings.push("RMA_NOTIFICATION_ENQUEUE_FAILED");
      }
    }

    if (notificationIds.length) {
      try {
        const dispatch = await this.notifications.dispatch(notificationIds);
        if (dispatch.failed > 0) warnings.push("RMA_NOTIFICATION_DISPATCH_FAILED");
      } catch {
        warnings.push("RMA_NOTIFICATION_DISPATCH_FAILED");
      }
    }
    return { warnings: Array.from(new Set(warnings)), notificationIds };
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
      catch { warnings.push("RMA_OLD_OWNER_RESOLUTION_FAILED"); }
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
    } catch {
      warnings.push("RMA_RECIPIENT_RESOLUTION_FAILED");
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
}
