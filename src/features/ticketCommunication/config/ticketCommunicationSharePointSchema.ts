export const TICKET_COMMUNICATION_LISTS = {
  threads: "TSS_TicketCommunicationThreads",
  messages: "TSS_TicketCommunicationMessages",
  vendorProfiles: "TSS_VendorCommunicationProfiles",
  archive: "TSS_TicketCommunicationArchive",
} as const;

export const TICKET_COMMUNICATION_THREAD_FIELDS = {
  threadKey: "ThreadKey",
  ticket: "TicketId",
  audience: "Audience",
  vendor: "VendorId",
  mailboxProfile: "MailboxProfileId",
  senderMailbox: "SenderMailbox",
  externalConversationId: "ExternalConversationId",
  rmaCase: "RmaCaseId",
  vendorSrNumber: "VendorSrNumber",
  status: "Status",
  lastMessageAt: "LastMessageAt",
  lastInboundAt: "LastInboundAt",
  lastOutboundAt: "LastOutboundAt",
  hasNewInbound: "HasNewInbound",
  idempotencyKey: "IdempotencyKey",
} as const;

export const TICKET_COMMUNICATION_MESSAGE_FIELDS = {
  messageKey: "MessageKey",
  thread: "ThreadId",
  ticket: "TicketId",
  direction: "Direction",
  fromAddress: "FromAddress",
  toRecipientsJson: "ToRecipientsJson",
  ccRecipientsJson: "CcRecipientsJson",
  replyToJson: "ReplyToJson",
  subject: "Subject",
  bodyPreview: "BodyPreview",
  originalEmlUrl: "OriginalEmlUrl",
  bodyContentUrl: "BodyContentUrl",
  attachmentsJson: "AttachmentsJson",
  archiveStatus: "ArchiveStatus",
  archiveRetryCount: "ArchiveRetryCount",
  archiveLastError: "ArchiveLastError",
  deliveryStatus: "DeliveryStatus",
  notificationLog: "NotificationLogId",
  internetMessageId: "InternetMessageId",
  graphImmutableId: "GraphImmutableId",
  currentProviderMessageId: "CurrentProviderMessageId",
  inReplyTo: "InReplyTo",
  referencesJson: "ReferencesJson",
  sentAt: "SentAt",
  receivedAt: "ReceivedAt",
  actorEmail: "ActorEmail",
  correlationId: "CorrelationId",
  idempotencyKey: "IdempotencyKey",
} as const;

export const TICKET_COMMUNICATION_PROFILE_FIELDS = {
  profileKey: "ProfileKey",
  profileName: "ProfileName",
  vendor: "VendorId",
  toRecipientsJson: "ToRecipientsJson",
  ccRecipientsJson: "CcRecipientsJson",
  senderMailbox: "SenderMailbox",
  replyToJson: "ReplyToJson",
  scopeType: "ScopeType",
  scopeKey: "ScopeKey",
  templateKey: "TemplateKey",
  priority: "Priority",
  isActive: "IsActive",
  effectiveFrom: "EffectiveFrom",
  effectiveTo: "EffectiveTo",
} as const;

export const THREAD_SELECT = [
  "Id", "OData__UIVersionString", "ThreadKey", "TicketId/Id", "Audience",
  "VendorId/Id", "MailboxProfileId/Id", "SenderMailbox", "ExternalConversationId",
  "RmaCaseId/Id", "VendorSrNumber", "Status", "LastMessageAt", "LastInboundAt",
  "LastOutboundAt", "HasNewInbound", "IdempotencyKey",
] as const;
export const THREAD_EXPAND = ["TicketId", "VendorId", "MailboxProfileId", "RmaCaseId"] as const;

export const MESSAGE_SELECT = [
  "Id", "OData__UIVersionString", "MessageKey", "ThreadId/Id", "ThreadId/ThreadKey",
  "TicketId/Id", "Direction", "FromAddress", "ToRecipientsJson", "CcRecipientsJson",
  "ReplyToJson", "Subject", "BodyPreview", "OriginalEmlUrl", "BodyContentUrl",
  "AttachmentsJson", "ArchiveStatus", "ArchiveRetryCount", "ArchiveLastError",
  "DeliveryStatus", "NotificationLogId/Id", "InternetMessageId", "GraphImmutableId",
  "CurrentProviderMessageId", "InReplyTo", "ReferencesJson", "SentAt", "ReceivedAt",
  "ActorEmail", "CorrelationId", "IdempotencyKey", "Created",
] as const;
export const MESSAGE_EXPAND = ["ThreadId", "TicketId", "NotificationLogId"] as const;

export const PROFILE_SELECT = [
  "Id", "OData__UIVersionString", "ProfileKey", "ProfileName", "VendorId/Id",
  "ToRecipientsJson", "CcRecipientsJson", "SenderMailbox", "ReplyToJson", "ScopeType",
  "ScopeKey", "TemplateKey", "Priority", "IsActive", "EffectiveFrom", "EffectiveTo",
] as const;
export const PROFILE_EXPAND = ["VendorId"] as const;
