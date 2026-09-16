import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_INTAKE_MESSAGES_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { IIntakeMessage } from "../models/IIntakeRequest";
import type {
  ICreateIntakeMessageRecord,
  IIntakeMessageReplyCandidate,
  IIntakeMessageRepository,
} from "../models/IIntakeRepositories";
import { INTAKE_MESSAGE_EXPAND, INTAKE_MESSAGE_SELECT } from "../config/intakeMessageSharePointSchema";
import { IntakeMessageODataMapper } from "../helpers/IntakeMessageODataMapper";

/**
 * Intake statuses that mean "already converted to a Ticket". A reply
 * referencing a message that belongs to one of these Intakes is not this
 * repository's concern — that belongs to IIntakeExistingThreadResolver
 * (TKT communication), not Intake-level reply matching.
 */
const CONVERTED_INTAKE_STATUSES: ReadonlySet<string> = new Set(["Confirmed", "Routed"]);

/** Bounds the OR'd OData filter so a long References chain can't build an unbounded query. */
const MAX_REPLY_REFERENCE_CANDIDATES = 10;

export default class SharePointIntakeMessageRepository extends ListRepository implements IIntakeMessageRepository {
  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  public async listByIntakeId(intakeId: number): Promise<readonly IIntakeMessage[]> {
    if (!this.context || !this.context.spHttpClient) return [];

    try {
      const result = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_MESSAGES_LIST_TITLE, {
        select: INTAKE_MESSAGE_SELECT.slice(),
        expand: INTAKE_MESSAGE_EXPAND.slice(),
        filter: `IntakeId/Id eq ${intakeId}`,
        orderBy: [{ field: "SequenceNo", ascending: true }],
        top: 100,
      });
      return IntakeMessageODataMapper.mapODataToIntakeMessages(result.items || []);
    } catch {
      // TSS_IntakeMessages may not be migrated on this site yet — treat as "no history".
      return [];
    }
  }

  public async getByIdempotencyKey(idempotencyKey: string): Promise<IIntakeMessage | undefined> {
    if (!idempotencyKey.trim() || !this.context || !this.context.spHttpClient) return undefined;

    try {
      const escaped = idempotencyKey.trim().replace(/'/g, "''");
      const result = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_MESSAGES_LIST_TITLE, {
        select: INTAKE_MESSAGE_SELECT.slice(),
        expand: INTAKE_MESSAGE_EXPAND.slice(),
        filter: `IdempotencyKey eq '${escaped}'`,
        top: 1,
      });
      const mapped = IntakeMessageODataMapper.mapODataToIntakeMessages(result.items || []);
      return mapped[0];
    } catch {
      return undefined;
    }
  }

  public async findCandidatesByReplyReference(
    internetMessageIds: readonly string[],
  ): Promise<readonly IIntakeMessageReplyCandidate[]> {
    const ids = internetMessageIds
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
      .slice(0, MAX_REPLY_REFERENCE_CANDIDATES);
    if (ids.length === 0 || !this.context || !this.context.spHttpClient) return [];

    try {
      const filter = ids
        .map((id) => `InternetMessageId eq '${id.replace(/'/g, "''")}'`)
        .join(" or ");
      const result = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_MESSAGES_LIST_TITLE, {
        select: INTAKE_MESSAGE_SELECT.slice(),
        expand: INTAKE_MESSAGE_EXPAND.slice(),
        filter: `(${filter})`,
        top: MAX_REPLY_REFERENCE_CANDIDATES * 2,
      });

      const candidates: IIntakeMessageReplyCandidate[] = [];
      for (const item of result.items || []) {
        const intakeObj = item.IntakeId as { Id?: number; Status?: string } | undefined;
        const intakeId = Number(intakeObj?.Id);
        const internetMessageId = item.InternetMessageId ? String(item.InternetMessageId) : "";
        const intakeStatus = String(intakeObj?.Status || "").trim();
        if (!Number.isSafeInteger(intakeId) || intakeId <= 0 || !internetMessageId) continue;
        // Only un-converted Intakes are this policy's concern — a converted
        // Intake's replies belong to IIntakeExistingThreadResolver instead.
        if (CONVERTED_INTAKE_STATUSES.has(intakeStatus)) continue;
        candidates.push({ intakeId, internetMessageId, intakeStatus });
      }
      return candidates;
    } catch {
      return [];
    }
  }

  public async create(input: ICreateIntakeMessageRecord): Promise<IIntakeMessage> {
    if (input.idempotencyKey?.trim()) {
      const duplicate = await this.getByIdempotencyKey(input.idempotencyKey);
      if (duplicate) return duplicate;
    }

    const payload: Record<string, unknown> = {
      IntakeIdId: input.intakeId,
      SequenceNo: input.sequenceNo,
      IsPrimary: input.isPrimary,
      Subject: input.subject,
      SenderEmail: input.senderEmail,
      SenderName: input.senderName,
      BodyOriginal: input.bodyOriginal,
      ReceivedAt: input.receivedAt,
    };
    if (input.internetMessageId?.trim()) payload.InternetMessageId = input.internetMessageId.trim();
    if (input.idempotencyKey?.trim()) payload.IdempotencyKey = input.idempotencyKey.trim();
    if (input.inReplyTo?.trim()) payload.InReplyTo = input.inReplyTo.trim();
    if (input.references && input.references.length > 0) payload.ReferencesJson = JSON.stringify(input.references);
    if (input.emailCcRecipients !== undefined) payload.CcRecipientsJson = JSON.stringify(input.emailCcRecipients);
    if (input.mailboxAddress?.trim()) payload.MailboxAddress = input.mailboxAddress.trim();
    if (input.graphImmutableId?.trim()) payload.GraphImmutableId = input.graphImmutableId.trim();
    if (input.currentProviderMessageId?.trim()) payload.CurrentProviderMessageId = input.currentProviderMessageId.trim();
    if (input.correlationId?.trim()) payload.CorrelationId = input.correlationId.trim();

    try {
      const result = await this.addItem<{ Id?: number; ID?: number }>(ENV_TSS_INTAKE_MESSAGES_LIST_TITLE, payload);
      const createdId = Number(result?.Id || result?.ID);
      if (!Number.isSafeInteger(createdId) || createdId <= 0) {
        throw new Error("SharePoint did not return a valid TSS_IntakeMessages ID");
      }
      const created = await this.getById(createdId);
      if (created) return created;
      // Write succeeded but re-read failed to shape the row — fall back to the input we sent.
      return { id: createdId, ...input };
    } catch (error) {
      if (input.idempotencyKey?.trim()) {
        const reconciled = await this.getByIdempotencyKey(input.idempotencyKey);
        if (reconciled) return reconciled;
      }
      throw error;
    }
  }

  private async getById(id: number): Promise<IIntakeMessage | undefined> {
    try {
      const row = await this.getItemById<Record<string, unknown>>(ENV_TSS_INTAKE_MESSAGES_LIST_TITLE, id, {
        select: INTAKE_MESSAGE_SELECT.slice(),
        expand: INTAKE_MESSAGE_EXPAND.slice(),
      });
      return row ? IntakeMessageODataMapper.mapODataToIntakeMessages([row])[0] : undefined;
    } catch {
      return undefined;
    }
  }
}
