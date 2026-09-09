import type {
  ICreateCommunicationMessageRecord,
  ICreateCommunicationThreadRecord,
  IUpdateCommunicationArchiveRecord,
  IUpdateCommunicationDeliveryRecord,
  IUpdateCommunicationThreadRecord,
  IVendorCommunicationProfile,
} from "../contracts/TicketCommunicationContracts";

const has = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);
const nullable = (value?: string): string | null => value && value.trim() ? value.trim() : null;
const hyperlink = (value?: string): { readonly Url: string; readonly Description: string } | null => {
  const url = nullable(value);
  return url ? { Url: url, Description: url } : null;
};

export const serializeThreadCreate = (input: ICreateCommunicationThreadRecord): Record<string, unknown> => ({
  Title: input.threadKey,
  ThreadKey: input.threadKey,
  TicketIdId: input.ticketId,
  Audience: input.audience,
  VendorIdId: input.vendorId || null,
  MailboxProfileIdId: input.mailboxProfileId || null,
  SenderMailbox: input.senderMailbox.trim().toLowerCase(),
  RmaCaseIdId: input.rmaCaseId || null,
  VendorSrNumber: nullable(input.vendorSrNumber),
  Status: input.status,
  HasNewInbound: false,
  IdempotencyKey: input.idempotencyKey,
});

export const serializeThreadPatch = (input: IUpdateCommunicationThreadRecord): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  const fields: Array<[keyof IUpdateCommunicationThreadRecord, string]> = [
    ["status", "Status"], ["externalConversationId", "ExternalConversationId"],
    ["rmaCaseId", "RmaCaseIdId"], ["vendorSrNumber", "VendorSrNumber"],
    ["lastMessageAt", "LastMessageAt"], ["lastInboundAt", "LastInboundAt"],
    ["lastOutboundAt", "LastOutboundAt"], ["hasNewInbound", "HasNewInbound"],
  ];
  fields.forEach(([key, field]) => { if (has(input, key)) payload[field] = input[key] ?? null; });
  return payload;
};

export const serializeMessageCreate = (input: ICreateCommunicationMessageRecord): Record<string, unknown> => ({
  Title: input.messageKey,
  MessageKey: input.messageKey,
  ThreadIdId: input.threadId,
  TicketIdId: input.ticketId,
  Direction: input.direction,
  FromAddress: input.fromAddress.trim().toLowerCase(),
  ToRecipientsJson: JSON.stringify(input.to),
  CcRecipientsJson: JSON.stringify(input.cc),
  ReplyToJson: JSON.stringify(input.replyTo),
  Subject: input.subject,
  BodyPreview: input.bodyPreview,
  ArchiveStatus: input.archiveStatus,
  ArchiveRetryCount: 0,
  DeliveryStatus: input.deliveryStatus,
  InternetMessageId: nullable(input.internetMessageId),
  GraphImmutableId: nullable(input.graphImmutableId),
  CurrentProviderMessageId: nullable(input.currentProviderMessageId),
  InReplyTo: nullable(input.inReplyTo),
  ReferencesJson: JSON.stringify(input.references),
  SentAt: null,
  ReceivedAt: input.direction === "Inbound" ? input.occurredAt : null,
  ActorEmail: nullable(input.actorEmail),
  CorrelationId: input.correlationId,
  IdempotencyKey: input.idempotencyKey,
});

export const serializeDeliveryPatch = (input: IUpdateCommunicationDeliveryRecord): Record<string, unknown> => {
  const payload: Record<string, unknown> = { DeliveryStatus: input.deliveryStatus };
  if (has(input, "notificationLogId")) payload.NotificationLogIdId = input.notificationLogId || null;
  if (has(input, "internetMessageId")) payload.InternetMessageId = nullable(input.internetMessageId);
  if (has(input, "graphImmutableId")) payload.GraphImmutableId = nullable(input.graphImmutableId);
  if (has(input, "currentProviderMessageId")) payload.CurrentProviderMessageId = nullable(input.currentProviderMessageId);
  if (has(input, "sentAt")) payload.SentAt = input.sentAt || null;
  return payload;
};

export const serializeArchivePatch = (input: IUpdateCommunicationArchiveRecord): Record<string, unknown> => ({
  ArchiveStatus: input.archiveStatus,
  OriginalEmlUrl: hyperlink(input.originalEmlUrl),
  BodyContentUrl: hyperlink(input.bodyContentUrl),
  AttachmentsJson: JSON.stringify(input.attachments),
  ArchiveRetryCount: input.archiveRetryCount,
  ArchiveLastError: nullable(input.archiveLastError),
});

export const serializeVendorProfile = (
  input: Omit<IVendorCommunicationProfile, "id" | "version">,
): Record<string, unknown> => ({
  Title: input.profileName,
  ProfileKey: input.profileKey,
  ProfileName: input.profileName,
  VendorIdId: input.vendorId,
  ToRecipientsJson: JSON.stringify(input.to),
  CcRecipientsJson: JSON.stringify(input.cc),
  SenderMailbox: input.senderMailbox.trim().toLowerCase(),
  ReplyToJson: JSON.stringify(input.replyTo),
  ScopeType: input.scopeType,
  ScopeKey: input.scopeType === "Global" ? null : nullable(input.scopeKey),
  TemplateKey: nullable(input.templateKey),
  Priority: input.priority,
  IsActive: input.isActive,
  EffectiveFrom: input.effectiveFrom || null,
  EffectiveTo: input.effectiveTo || null,
});
