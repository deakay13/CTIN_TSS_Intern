import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
  SlaNotificationChannel,
  SlaNotificationStatus,
} from "../models/ISlaNotification";
import type { SlaWarningAction } from "../models/ISlaPolicyAdministration";
import type { TicketSlaTarget } from "../models/ITicketSla";

interface ILookupValue {
  Id: number;
  TicketCode?: string;
}

type INotificationItem = Record<
  string,
  string | number | ILookupValue | undefined
>;

const invalidNotificationWarningIds = new Set<number | string>();

/** Durable outbox adapter backed by the existing TSS_NotificationLogs list. */
export default class SharePointSlaNotificationRepository
  extends ListRepository
implements ISlaNotificationRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async appendIfAbsent(
    record: ISlaNotificationOutboxRecord,
  ): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }> {
    const existing = await this.getItems<INotificationItem>(this.listTitle(), {
      select: ["Id"],
      filter: `IdempotencyKey eq '${this.escape(record.idempotencyKey)}'`,
      top: 1,
    });
    if (existing.items.length && typeof existing.items[0].Id === "number") {
      return { record: { ...record, id: existing.items[0].Id }, created: false };
    }
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), this.toPayload(record));
    if (!created.Id) throw new Error("SharePoint did not return the notification log ID.");
    return { record: { ...record, id: created.Id }, created: true };
  }

  public async getAll(): Promise<readonly ISlaNotificationOutboxRecord[]> {
    const items = await this.getAllItems<INotificationItem>(this.listTitle(), {
      select: this.selectFields(),
      expand: ["TicketId", "TicketSLAId", "ProjectId", "SLADefinitionId", "WarningRuleId"],
      filter: "SourceModule eq 'SLA'",
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return this.mapItems(items);
  }

  public async getDue(
    asOf: Date,
    batchSize: number,
  ): Promise<readonly ISlaNotificationOutboxRecord[]> {
    if (!Number.isInteger(batchSize) || batchSize <= 0 || batchSize >= 5000) {
      throw new Error("Notification batch size must be an integer in [1, 4999].");
    }
    const instant = asOf.toISOString();
    const result = await this.getItems<INotificationItem>(this.listTitle(), {
      select: this.selectFields(),
      expand: ["TicketId", "TicketSLAId", "ProjectId", "SLADefinitionId", "WarningRuleId"],
      filter: `SourceModule eq 'SLA' and (Status eq 'Pending' or Status eq 'Failed') and NextAttemptAt le '${instant}'`,
      orderBy: [{ field: "NextAttemptAt", ascending: true }, { field: "Id", ascending: true }],
      top: batchSize,
    });
    // A malformed historical row must not block valid notifications in the
    // same batch. mapItems keeps the invalid row out of the dispatch queue
    // and emits one deduplicated diagnostic with its SharePoint ID.
    return this.mapItems(result.items);
  }

  public async save(record: ISlaNotificationOutboxRecord): Promise<ISlaNotificationOutboxRecord> {
    if (!record.id) throw new Error("Notification log ID is required for update.");
    await this.updateItem(this.listTitle(), record.id, this.toPayload(record));
    return { ...record, recipients: record.recipients.slice() };
  }

  private toPayload(record: ISlaNotificationOutboxRecord): Record<string, unknown> {
    if (record.target === "update") {
      throw new Error("TSS_NotificationLogs does not support the update target choice.");
    }
    return {
      Title: record.ticketCode,
      EntityKey: record.idempotencyKey,
      IdempotencyKey: record.idempotencyKey,
      TicketIdId: record.ticketId,
      TicketSLAIdId: record.ticketSlaId,
      ProjectIdId: record.projectId > 0 ? record.projectId : undefined,
      SLADefinitionIdId: record.policyId > 0 ? record.policyId : undefined,
      WarningRuleIdId: record.warningRuleId > 0 ? record.warningRuleId : undefined,
      Target: record.target,
      ActionType: this.toSharePointAction(record.action),
      Channel: record.channel,
      RecipientsJson: JSON.stringify(record.recipients),
      Status: record.status,
      RetryCount: record.retryCount,
      MaxRetries: record.maxRetries,
      NextAttemptAt: record.nextAttemptAt?.toISOString(),
      SentAt: record.sentAt?.toISOString(),
      LastError: record.lastError,
      SourceModule: "SLA",
    };
  }

  private map(item: INotificationItem): ISlaNotificationOutboxRecord {
    const ticket = this.lookup(item.TicketId, "TicketId", item.TicketIdId);
    const recipients = this.parseRecipients(item.RecipientsJson);
    const ticketSla = this.optionalLookup(item.TicketSLAId);
    const project = this.optionalLookup(item.ProjectId);
    const policy = this.optionalLookup(item.SLADefinitionId);
    const warningRule = this.optionalLookup(item.WarningRuleId);
    const idempotencyKey = this.requiredString(item.IdempotencyKey || item.EntityKey, "IdempotencyKey");
    return {
      id: this.number(item.Id, "Id"),
      idempotencyKey,
      ticketSlaId: ticketSla?.Id,
      ticketId: ticket.Id,
      ticketCode: ticket.TicketCode || String(ticket.Id),
      projectId: project?.Id || 0,
      policyId: policy?.Id || 0,
      // TSS_NotificationLogs has no policy-version column. The SLA automation
      // key starts with ticketId:policyVersion, so retain that immutable value
      // when rebuilding the outbox model after a refresh.
      policyVersion: this.versionFromIdempotencyKey(idempotencyKey),
      warningRuleId: warningRule?.Id || 0,
      target: this.target(item.Target),
      action: this.action(item.ActionType),
      channel: this.channel(item.Channel),
      recipients,
      status: this.status(item.Status),
      retryCount: this.number(item.RetryCount, "RetryCount", false),
      maxRetries: this.number(item.MaxRetries, "MaxRetries", false) || 5,
      nextAttemptAt: this.date(item.NextAttemptAt),
      sentAt: this.date(item.SentAt),
      lastError: typeof item.LastError === "string" ? item.LastError : undefined,
      createdAt: this.date(item.Created) || new Date(0),
      updatedAt: this.date(item.Modified) || new Date(0),
    };
  }

  private mapItems(items: readonly INotificationItem[]): readonly ISlaNotificationOutboxRecord[] {
    const invalidItems: Array<{ id: number | string; error: string }> = [];
    const records = items.reduce<ISlaNotificationOutboxRecord[]>((mapped, item) => {
      try {
        mapped.push(this.map(item));
      } catch (_caught) {
        const warningId = typeof item.Id === "number" || typeof item.Id === "string"
          ? item.Id
          : "unknown";
        if (!invalidNotificationWarningIds.has(warningId)) {
          invalidItems.push({
            id: warningId,
            error: this.describeInvalidItem(item),
          });
        }
        invalidNotificationWarningIds.add(warningId);
      }
      return mapped;
    }, []);
    if (invalidItems.length) {
      console.warn("[SLA_NOTIFICATION_LOG_INVALID]", JSON.stringify({
        sourceModule: "SLA",
        count: invalidItems.length,
        items: invalidItems,
      }));
    }
    return records;
  }

  private describeInvalidItem(item: INotificationItem): string {
    const issues: string[] = [];
    if (!this.optionalLookup(item.TicketId, item.TicketIdId)) issues.push("TicketId missing or not expanded");
    if (typeof item.IdempotencyKey !== "string" && typeof item.EntityKey !== "string") issues.push("IdempotencyKey missing");
    if (item.Target !== "response" && item.Target !== "onsite" && item.Target !== "workaround" && item.Target !== "resolution") issues.push(`Target=${String(item.Target)}`);
    if (item.ActionType !== "Warn" && item.ActionType !== "L1" && item.ActionType !== "L2" && item.ActionType !== "L3" && item.ActionType !== "Leadership" && item.ActionType !== "EscalateL1" && item.ActionType !== "EscalateL2" && item.ActionType !== "EscalateL3") issues.push(`ActionType=${String(item.ActionType)}`);
    if (item.Channel !== "Email" && item.Channel !== "Teams") issues.push(`Channel=${String(item.Channel)}`);
    if (item.Status !== "Pending" && item.Status !== "Sent" && item.Status !== "Failed" && item.Status !== "DeadLetter") issues.push(`Status=${String(item.Status)}`);
    return issues.length ? issues.join("; ") : "Unknown mapping error";
  }

  private selectFields(): string[] {
    return [
      "Id", "Title", "EntityKey", "IdempotencyKey", "TicketIdId", "TicketId/Id", "TicketId/TicketCode",
      "TicketSLAId/Id", "ProjectId/Id", "SLADefinitionId/Id", "WarningRuleId/Id",
      "Target", "ActionType", "Channel", "RecipientsJson", "Status", "RetryCount",
      "MaxRetries", "NextAttemptAt", "SentAt", "LastError", "Created", "Modified",
    ];
  }

  private lookup(value: INotificationItem[string], field: string, fallbackId?: INotificationItem[string]): ILookupValue {
    const result = this.optionalLookup(value, fallbackId);
    if (!result) throw new Error(`Notification field '${field}' is required.`);
    return result;
  }

  private optionalLookup(value: INotificationItem[string], fallbackId?: INotificationItem[string]): ILookupValue | undefined {
    if (value && typeof value === "object" && Number.isInteger(value.Id)) return value;
    return typeof fallbackId === "number" && Number.isInteger(fallbackId) && fallbackId > 0
      ? { Id: fallbackId }
      : undefined;
  }

  private parseRecipients(value: INotificationItem[string]): readonly string[] {
    if (typeof value !== "string" || !value.trim()) return [];
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
    } catch (_error) {
      return [];
    }
  }

  private target(value: INotificationItem[string]): TicketSlaTarget {
    if (value === "response" || value === "onsite" || value === "workaround" || value === "resolution") return value;
    throw new Error("Notification has an invalid Target.");
  }

  private action(value: INotificationItem[string]): SlaWarningAction {
    if (value === "EscalateL1") return "L1";
    if (value === "EscalateL2") return "L2";
    if (value === "EscalateL3") return "L3";
    if (value === "Warn" || value === "L1" || value === "L2" || value === "L3" || value === "Leadership") return value;
    throw new Error("Notification has an invalid ActionType.");
  }

  private toSharePointAction(value: SlaWarningAction): string {
    return value;
  }

  private channel(value: INotificationItem[string]): SlaNotificationChannel {
    if (value === "Email" || value === "Teams") return value;
    throw new Error("Notification has an invalid Channel.");
  }

  private status(value: INotificationItem[string]): SlaNotificationStatus {
    if (value === "Pending" || value === "Sent" || value === "Failed" || value === "DeadLetter") return value;
    throw new Error("Notification has an invalid Status.");
  }

  private date(value: INotificationItem[string]): Date | undefined {
    if (typeof value !== "string" || !value) return undefined;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }

  private number(value: INotificationItem[string], field: string, required = true): number {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (!required) return 0;
    throw new Error(`Notification field '${field}' is required.`);
  }

  private requiredString(value: INotificationItem[string], field: string): string {
    if (typeof value === "string" && value.trim()) return value;
    throw new Error(`Notification field '${field}' is required.`);
  }

  private versionFromIdempotencyKey(value: string): number {
    const version = Number(value.split(":")[1]);
    return Number.isInteger(version) && version > 0 ? version : 0;
  }

  private escape(value: string): string { return value.replace(/'/g, "''"); }

  private listTitle(): string {
    if (!ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE) throw new Error("TSS_NOTIFICATION_LOGS_LIST_TITLE is not configured.");
    return ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE;
  }
}
