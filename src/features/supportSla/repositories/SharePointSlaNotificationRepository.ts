import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { SLA_NOTIFICATION_LOG_FIELDS } from "../config/supportSlaSharePointSchema";
import type {
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
  SlaNotificationChannel,
  SlaNotificationStatus,
} from "../models/ISlaNotification";
import type { SlaWarningAction } from "../models/ISlaPolicyAdministration";
import type { TicketSlaTarget } from "../models/ITicketSla";

type ILookupValue = { readonly Id: number };
type IOutboxItem = Record<string, unknown>;

const SOURCE_MODULE = "SLA";
const STATUS_VALUES: readonly SlaNotificationStatus[] = ["Pending", "Sent", "Failed", "DeadLetter"];
const CHANNEL_VALUES: readonly SlaNotificationChannel[] = ["Email", "Teams"];
const TARGET_VALUES: readonly TicketSlaTarget[] = ["response", "onsite", "workaround", "resolution"];
const ACTION_VALUES: readonly SlaWarningAction[] = ["Warn", "EscalateL1", "EscalateL2", "EscalateL3", "Leadership"];

const fields = SLA_NOTIFICATION_LOG_FIELDS;
const select = [
  "Id",
  "Title",
  fields.entityKey,
  fields.sourceModule,
  fields.idempotencyKey,
  `${fields.ticketLookup}/Id`,
  `${fields.ticketSlaLookup}/Id`,
  `${fields.projectLookup}/Id`,
  `${fields.slaDefinitionLookup}/Id`,
  `${fields.warningRuleLookup}/Id`,
  fields.target,
  fields.actionType,
  fields.channel,
  fields.status,
  fields.recipientsJson,
  fields.retryCount,
  fields.maxRetries,
  fields.nextAttemptAt,
  fields.sentAt,
  fields.lastError,
  "Created",
  "Modified",
];
const expand = [fields.ticketLookup, fields.ticketSlaLookup, fields.projectLookup, fields.slaDefinitionLookup, fields.warningRuleLookup];

/** SLA-owned projection of the shared NotificationLogs list. Invalid shared rows
 * fail closed so they can never be delivered or counted as SLA escalation. */
export default class SharePointSlaNotificationRepository extends ListRepository implements ISlaNotificationRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async appendIfAbsent(record: ISlaNotificationOutboxRecord): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }> {
    this.assertRecord(record);
    const existing = await this.findByKey(record.idempotencyKey);
    if (existing) return { record: existing, created: false };
    try {
      const created = await this.addItem<{ Id?: number }>(this.listTitle(), this.toPayload(record));
      return { record: { ...record, id: this.positiveId(created.Id) }, created: true };
    } catch (error) {
      // IdempotencyKey is a unique index. A concurrent winner is safe to reuse;
      // every other failure remains visible to the caller.
      const concurrent = await this.findByKey(record.idempotencyKey);
      if (concurrent) return { record: concurrent, created: false };
      throw error;
    }
  }

  public async getAll(): Promise<readonly ISlaNotificationOutboxRecord[]> {
    const rows = await this.getAllItems<IOutboxItem>(this.listTitle(), {
      select,
      expand,
      filter: `${fields.sourceModule} eq '${SOURCE_MODULE}'`,
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return rows.map((row) => this.map(row));
  }

  public async getDue(asOf: Date, batchSize: number): Promise<readonly ISlaNotificationOutboxRecord[]> {
    if (!Number.isInteger(batchSize) || batchSize <= 0 || batchSize >= 5000 || !Number.isFinite(asOf.getTime())) {
      throw new Error("SLA_NOTIFICATION_OUTBOX_QUERY_INVALID");
    }
    const result = await this.getItems<IOutboxItem>(this.listTitle(), {
      select,
      expand,
      filter: `${fields.sourceModule} eq '${SOURCE_MODULE}' and (${fields.status} eq 'Pending' or ${fields.status} eq 'Failed') and ${fields.nextAttemptAt} le '${asOf.toISOString()}'`,
      orderBy: [{ field: fields.nextAttemptAt, ascending: true }, { field: "Id", ascending: true }],
      top: batchSize,
    });
    return result.items.map((row) => this.map(row));
  }

  public async save(record: ISlaNotificationOutboxRecord): Promise<ISlaNotificationOutboxRecord> {
    this.assertRecord(record);
    const id = this.positiveId(record.id);
    await this.updateItem(this.listTitle(), id, this.toPayload(record));
    return { ...record };
  }

  private async findByKey(idempotencyKey: string): Promise<ISlaNotificationOutboxRecord | undefined> {
    const escaped = idempotencyKey.replace(/'/g, "''");
    const result = await this.getItems<IOutboxItem>(this.listTitle(), {
      select,
      expand,
      filter: `${fields.sourceModule} eq '${SOURCE_MODULE}' and ${fields.idempotencyKey} eq '${escaped}'`,
      top: 2,
    });
    if (result.items.length > 1) throw new Error("SLA_NOTIFICATION_OUTBOX_DUPLICATE_KEY");
    return result.items.length === 1 ? this.map(result.items[0]) : undefined;
  }

  private toPayload(record: ISlaNotificationOutboxRecord): Record<string, unknown> {
    return {
      Title: record.idempotencyKey,
      [fields.entityKey]: record.idempotencyKey,
      [fields.sourceModule]: SOURCE_MODULE,
      [fields.idempotencyKey]: record.idempotencyKey,
      [`${fields.ticketLookup}Id`]: record.ticketId,
      [`${fields.ticketSlaLookup}Id`]: record.ticketSlaId,
      [`${fields.projectLookup}Id`]: record.projectId,
      [`${fields.slaDefinitionLookup}Id`]: record.policyId,
      [`${fields.warningRuleLookup}Id`]: record.warningRuleId,
      [fields.target]: record.target,
      [fields.actionType]: record.action,
      [fields.channel]: record.channel,
      [fields.status]: record.status,
      [fields.recipientsJson]: JSON.stringify(record.recipients),
      [fields.retryCount]: record.retryCount,
      [fields.maxRetries]: record.maxRetries,
      [fields.nextAttemptAt]: record.nextAttemptAt?.toISOString(),
      [fields.sentAt]: record.sentAt?.toISOString(),
      [fields.lastError]: record.lastError,
    };
  }

  private map(row: IOutboxItem): ISlaNotificationOutboxRecord {
    if (row[fields.sourceModule] !== SOURCE_MODULE) this.fail();
    const recipients = this.recipients(row[fields.recipientsJson]);
    return {
      id: this.positiveId(row.Id),
      idempotencyKey: this.text(row[fields.idempotencyKey]),
      ticketSlaId: this.lookupId(row, fields.ticketSlaLookup),
      ticketId: this.lookupId(row, fields.ticketLookup),
      ticketCode: this.text(row.Title),
      projectId: this.lookupId(row, fields.projectLookup),
      policyId: this.lookupId(row, fields.slaDefinitionLookup),
      policyVersion: 0,
      warningRuleId: this.lookupId(row, fields.warningRuleLookup),
      target: this.choice(row[fields.target], TARGET_VALUES),
      action: this.choice(row[fields.actionType], ACTION_VALUES),
      channel: this.choice(row[fields.channel], CHANNEL_VALUES),
      status: this.choice(row[fields.status], STATUS_VALUES),
      recipients,
      retryCount: this.nonNegativeInt(row[fields.retryCount]),
      maxRetries: this.positiveId(row[fields.maxRetries]),
      nextAttemptAt: this.optionalDate(row[fields.nextAttemptAt]),
      sentAt: this.optionalDate(row[fields.sentAt]),
      lastError: this.optionalText(row[fields.lastError]),
      createdAt: this.date(row.Created),
      updatedAt: this.date(row.Modified),
    };
  }

  private assertRecord(record: ISlaNotificationOutboxRecord): void {
    if (!record || !this.textOrUndefined(record.idempotencyKey) || !this.textOrUndefined(record.ticketCode) || !this.choiceOrUndefined(record.target, TARGET_VALUES) || !this.choiceOrUndefined(record.action, ACTION_VALUES) || !this.choiceOrUndefined(record.channel, CHANNEL_VALUES) || !this.choiceOrUndefined(record.status, STATUS_VALUES) || !Array.isArray(record.recipients) || record.recipients.length === 0 || !Number.isFinite(record.createdAt.getTime()) || !Number.isFinite(record.updatedAt.getTime())) this.fail();
    this.positiveId(record.ticketSlaId); this.positiveId(record.ticketId); this.positiveId(record.projectId); this.positiveId(record.policyId); this.positiveId(record.warningRuleId); this.nonNegativeInt(record.retryCount); this.positiveId(record.maxRetries);
  }

  private lookupId(row: IOutboxItem, field: string): number { return this.positiveId((row[field] as ILookupValue | undefined)?.Id); }
  private text(value: unknown): string { if (!this.textOrUndefined(value)) this.fail(); return value as string; }
  private optionalText(value: unknown): string | undefined { return value === undefined || value === null || value === "" ? undefined : this.text(value); }
  private textOrUndefined(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
  private positiveId(value: unknown): number { if (!Number.isInteger(value) || Number(value) <= 0) this.fail(); return Number(value); }
  private nonNegativeInt(value: unknown): number { if (!Number.isInteger(value) || Number(value) < 0) this.fail(); return Number(value); }
  private choice<T extends string>(value: unknown, allowed: readonly T[]): T { if (!this.choiceOrUndefined(value, allowed)) this.fail(); return value as T; }
  private choiceOrUndefined<T extends string>(value: unknown, allowed: readonly T[]): value is T { return typeof value === "string" && allowed.indexOf(value as T) >= 0; }
  private date(value: unknown): Date { const date = this.optionalDate(value); if (!date) this.fail(); return date; }
  private optionalDate(value: unknown): Date | undefined { if (value === undefined || value === null) return undefined; if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) this.fail(); return new Date(value); }
  private recipients(value: unknown): readonly string[] { if (typeof value !== "string") this.fail(); try { const parsed = JSON.parse(value); if (!Array.isArray(parsed) || parsed.length === 0 || parsed.some((item) => !this.textOrUndefined(item))) this.fail(); return parsed.slice(); } catch (_error) { return this.fail(); } }
  private listTitle(): string { if (!ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE) throw new Error("TSS_NOTIFICATION_LOGS_LIST_TITLE is not configured."); return ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE; }
  private fail(): never { throw new Error("SLA_NOTIFICATION_OUTBOX_INVALID"); }
}
