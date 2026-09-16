import type { IIntakeMessage } from "../models/IIntakeRequest";
import { IntakeODataMapper } from "./IntakeODataMapper";
import { readIntakeEmailCc } from "./intakeEmailCcMapper";

/** Reads a plain JSON string array (e.g. ReferencesJson), tolerating malformed/empty values. */
const readJsonStringArray = (raw: unknown): readonly string[] | undefined => {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items)) return undefined;
    return items.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  } catch {
    return undefined;
  }
};

export class IntakeMessageODataMapper {
  public static mapODataToIntakeMessages(items: Record<string, unknown>[]): IIntakeMessage[] {
    return items.map((item) => {
      const intakeObj = item.IntakeId as { Id?: number } | undefined;
      const intakeId = Number(intakeObj?.Id ?? item.IntakeIdId ?? item.IntakeId ?? 0);

      return {
        id: Number(item.Id),
        intakeId,
        internetMessageId: item.InternetMessageId ? String(item.InternetMessageId) : undefined,
        idempotencyKey: item.IdempotencyKey ? String(item.IdempotencyKey) : undefined,
        inReplyTo: item.InReplyTo ? String(item.InReplyTo) : undefined,
        references: readJsonStringArray(item.ReferencesJson),
        sequenceNo: Number(item.SequenceNo || 1),
        isPrimary: item.IsPrimary === true || item.IsPrimary === "1" || String(item.IsPrimary).toLowerCase() === "true",
        subject: IntakeODataMapper.sanitizeText(item.Subject),
        senderEmail: String(item.SenderEmail || "").trim(),
        senderName: IntakeODataMapper.sanitizeText(item.SenderName),
        emailCcRecipients: readIntakeEmailCc(item.CcRecipientsJson),
        bodyOriginal: String(item.BodyOriginal || "").trim(),
        mailboxAddress: item.MailboxAddress ? String(item.MailboxAddress) : undefined,
        graphImmutableId: item.GraphImmutableId ? String(item.GraphImmutableId) : undefined,
        currentProviderMessageId: item.CurrentProviderMessageId ? String(item.CurrentProviderMessageId) : undefined,
        receivedAt: String(item.ReceivedAt || item.Created || new Date().toISOString()),
        correlationId: item.CorrelationId ? String(item.CorrelationId) : undefined,
      };
    });
  }
}
