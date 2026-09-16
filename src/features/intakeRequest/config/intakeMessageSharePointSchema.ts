export const INTAKE_MESSAGE_LIST = "TSS_IntakeMessages" as const;

export const INTAKE_MESSAGE_FIELDS = {
  intake: "IntakeId",
  internetMessageId: "InternetMessageId",
  idempotencyKey: "IdempotencyKey",
  inReplyTo: "InReplyTo",
  referencesJson: "ReferencesJson",
  sequenceNo: "SequenceNo",
  isPrimary: "IsPrimary",
  subject: "Subject",
  senderEmail: "SenderEmail",
  senderName: "SenderName",
  ccRecipientsJson: "CcRecipientsJson",
  bodyOriginal: "BodyOriginal",
  mailboxAddress: "MailboxAddress",
  graphImmutableId: "GraphImmutableId",
  currentProviderMessageId: "CurrentProviderMessageId",
  receivedAt: "ReceivedAt",
  correlationId: "CorrelationId",
} as const;

export const INTAKE_MESSAGE_SELECT = [
  "Id", "IntakeId/Id", "IntakeId/Status", "InternetMessageId", "IdempotencyKey",
  "InReplyTo", "ReferencesJson", "SequenceNo", "IsPrimary", "Subject",
  "SenderEmail", "SenderName", "CcRecipientsJson", "BodyOriginal",
  "MailboxAddress", "GraphImmutableId", "CurrentProviderMessageId",
  "ReceivedAt", "CorrelationId", "Created",
] as const;

export const INTAKE_MESSAGE_EXPAND = ["IntakeId"] as const;
