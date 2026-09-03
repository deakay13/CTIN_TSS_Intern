import type {
  ICommunicationAddress,
  ICommunicationAttachmentReference,
  ITicketCommunicationMessage,
  ITicketCommunicationThread,
  IVendorCommunicationProfile,
} from "../contracts/TicketCommunicationContracts";
import {
  COMMUNICATION_ADDRESS_SOURCES,
  TICKET_COMMUNICATION_ARCHIVE_STATUSES,
  TICKET_COMMUNICATION_DELIVERY_STATUSES,
  TICKET_COMMUNICATION_DIRECTIONS,
  TICKET_COMMUNICATION_THREAD_STATUSES,
  TicketCommunicationError,
} from "../contracts/TicketCommunicationContracts";

type Row = Record<string, unknown>;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const rowValue = (value: unknown): Row | undefined => value && typeof value === "object" && !Array.isArray(value)
  ? value as Row
  : undefined;

const text = (value: unknown): string | undefined => typeof value === "string" && value.trim() ? value.trim() : undefined;
const requiredText = (row: Row, field: string): string => {
  const value = text(row[field]);
  if (!value) throw mappingError(field);
  return value;
};
const requiredEmail = (row: Row, field: string): string => {
  const value = requiredText(row, field).toLowerCase();
  if (!EMAIL_PATTERN.test(value)) throw mappingError(field);
  return value;
};
const numberValue = (value: unknown): number | undefined => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};
const lookupId = (row: Row, field: string): number | undefined => numberValue(rowValue(row[field])?.Id ?? row[`${field}Id`]);
const requiredId = (row: Row, field: string): number => {
  const value = field === "Id" ? numberValue(row.Id) : lookupId(row, field);
  if (!value) throw mappingError(field);
  return value;
};
const mappingError = (field: string): TicketCommunicationError =>
  new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", `Dữ liệu Communication thiếu hoặc sai trường ${field}.`);
const enumValue = <T extends string>(value: unknown, allowed: readonly T[], field: string): T => {
  if (typeof value === "string" && allowed.indexOf(value as T) >= 0) return value as T;
  throw mappingError(field);
};

const parseJsonArray = <T>(value: unknown, field: string, guard: (item: unknown) => item is T): readonly T[] => {
  if (value === null || value === undefined || value === "") return [];
  try {
    const parsed: unknown = typeof value === "string" ? JSON.parse(value) : value;
    if (!Array.isArray(parsed) || !parsed.every(guard)) throw new Error("shape");
    return parsed;
  } catch {
    throw mappingError(field);
  }
};

const isAddress = (value: unknown): value is ICommunicationAddress => {
  const row = rowValue(value);
  return Boolean(row && typeof row.address === "string" && EMAIL_PATTERN.test(row.address.trim())
    && typeof row.source === "string" && (COMMUNICATION_ADDRESS_SOURCES as readonly string[]).indexOf(row.source) >= 0);
};
const isAttachment = (value: unknown): value is ICommunicationAttachmentReference => {
  const row = rowValue(value);
  return Boolean(row && typeof row.attachmentKey === "string" && row.attachmentKey.trim()
    && typeof row.fileName === "string" && row.fileName.trim()
    && typeof row.size === "number" && Number.isFinite(row.size) && row.size >= 0
    && typeof row.archiveStatus === "string" && (TICKET_COMMUNICATION_ARCHIVE_STATUSES as readonly string[]).indexOf(row.archiveStatus) >= 0);
};

const booleanValue = (value: unknown): boolean => value === true || value === 1 || value === "1" || value === "true";

export const extractCommunicationVersion = (row: Row): string => {
  const value = text(row["@odata.etag"]) || text(rowValue(row.__metadata)?.etag) || text(row.OData__UIVersionString);
  if (!value) throw mappingError("ETag");
  return value;
};

export const mapCommunicationThread = (row: Row): ITicketCommunicationThread => {
  const common = {
    id: requiredId(row, "Id"),
    version: extractCommunicationVersion(row),
    threadKey: requiredText(row, "ThreadKey"),
    ticketId: requiredId(row, "TicketId"),
    senderMailbox: requiredEmail(row, "SenderMailbox"),
    externalConversationId: text(row.ExternalConversationId),
    vendorSrNumber: text(row.VendorSrNumber),
    status: enumValue(row.Status, TICKET_COMMUNICATION_THREAD_STATUSES, "Status"),
    lastMessageAt: text(row.LastMessageAt),
    lastInboundAt: text(row.LastInboundAt),
    lastOutboundAt: text(row.LastOutboundAt),
    hasNewInbound: booleanValue(row.HasNewInbound),
    idempotencyKey: requiredText(row, "IdempotencyKey"),
  };
  if (row.Audience === "Customer") {
    if (lookupId(row, "VendorId") || lookupId(row, "MailboxProfileId") || lookupId(row, "RmaCaseId")) throw mappingError("Audience");
    return { ...common, audience: "Customer" };
  }
  if (row.Audience !== "Vendor") throw mappingError("Audience");
  return {
    ...common,
    audience: "Vendor",
    vendorId: requiredId(row, "VendorId"),
    mailboxProfileId: requiredId(row, "MailboxProfileId"),
    rmaCaseId: lookupId(row, "RmaCaseId"),
  };
};

export const mapCommunicationMessage = (row: Row): ITicketCommunicationMessage => ({
  id: requiredId(row, "Id"),
  version: extractCommunicationVersion(row),
  messageKey: requiredText(row, "MessageKey"),
  threadId: requiredId(row, "ThreadId"),
  threadKey: requiredText(rowValue(row.ThreadId) || {}, "ThreadKey"),
  ticketId: requiredId(row, "TicketId"),
  direction: enumValue(row.Direction, TICKET_COMMUNICATION_DIRECTIONS, "Direction"),
  fromAddress: requiredEmail(row, "FromAddress"),
  to: parseJsonArray(row.ToRecipientsJson, "ToRecipientsJson", isAddress),
  cc: parseJsonArray(row.CcRecipientsJson, "CcRecipientsJson", isAddress),
  replyTo: parseJsonArray(row.ReplyToJson, "ReplyToJson", isAddress),
  subject: requiredText(row, "Subject"),
  bodyPreview: text(row.BodyPreview) || "",
  originalEmlUrl: text(rowValue(row.OriginalEmlUrl)?.Url ?? row.OriginalEmlUrl),
  bodyContentUrl: text(rowValue(row.BodyContentUrl)?.Url ?? row.BodyContentUrl),
  attachments: parseJsonArray(row.AttachmentsJson, "AttachmentsJson", isAttachment),
  archiveStatus: enumValue(row.ArchiveStatus, TICKET_COMMUNICATION_ARCHIVE_STATUSES, "ArchiveStatus"),
  archiveRetryCount: Number(row.ArchiveRetryCount) || 0,
  archiveLastError: text(row.ArchiveLastError),
  deliveryStatus: enumValue(row.DeliveryStatus, TICKET_COMMUNICATION_DELIVERY_STATUSES, "DeliveryStatus"),
  notificationLogId: lookupId(row, "NotificationLogId"),
  internetMessageId: text(row.InternetMessageId),
  graphImmutableId: text(row.GraphImmutableId),
  currentProviderMessageId: text(row.CurrentProviderMessageId),
  inReplyTo: text(row.InReplyTo),
  references: parseJsonArray(row.ReferencesJson, "ReferencesJson", (item): item is string => typeof item === "string"),
  sentAt: text(row.SentAt),
  receivedAt: text(row.ReceivedAt),
  actorEmail: text(row.ActorEmail),
  occurredAt: text(row.ReceivedAt) || text(row.SentAt) || requiredText(row, "Created"),
  correlationId: requiredText(row, "CorrelationId"),
  idempotencyKey: requiredText(row, "IdempotencyKey"),
});

export const mapVendorCommunicationProfile = (row: Row): IVendorCommunicationProfile => {
  const scopeType = enumValue(row.ScopeType, ["Global", "Region", "Project", "Service"] as const, "ScopeType");
  const scopeKey = text(row.ScopeKey);
  if (scopeType !== "Global" && !scopeKey) throw mappingError("ScopeKey");
  return {
    id: requiredId(row, "Id"),
    version: extractCommunicationVersion(row),
    profileKey: requiredText(row, "ProfileKey"),
    profileName: requiredText(row, "ProfileName"),
    vendorId: requiredId(row, "VendorId"),
    to: parseJsonArray(row.ToRecipientsJson, "ToRecipientsJson", isAddress),
    cc: parseJsonArray(row.CcRecipientsJson, "CcRecipientsJson", isAddress),
    senderMailbox: requiredEmail(row, "SenderMailbox"),
    replyTo: parseJsonArray(row.ReplyToJson, "ReplyToJson", isAddress),
    scopeType,
    scopeKey,
    templateKey: text(row.TemplateKey),
    priority: Number(row.Priority) || 0,
    isActive: booleanValue(row.IsActive),
    effectiveFrom: text(row.EffectiveFrom),
    effectiveTo: text(row.EffectiveTo),
  };
};
