import * as fs from "fs";
import * as path from "path";

const guidePath = path.resolve(
  process.cwd(),
  ".docs/knowledge/sharepoint/TKT/communication/manual-create-tkt-communication-schema.md",
);

const guide = fs.readFileSync(guidePath, "utf8");

describe("TKT Communication manual SharePoint setup guide", () => {
  it("documents every list, library and approved field name", () => {
    [
      "TSS_VendorCommunicationProfiles",
      "TSS_TicketCommunicationThreads",
      "TSS_TicketCommunicationMessages",
      "TSS_TicketCommunicationArchive",
      "TSS_TicketActivities",
      "TSS_Tickets",
      "TSS_NotificationLogs",
      "TSS_Vendor",
      "TSS_RMACases",
    ].forEach((name) => expect(guide).toContain(name));

    [
      "ProfileKey", "ProfileName", "VendorId", "ToRecipientsJson", "CcRecipientsJson", "SenderMailbox",
      "ReplyToJson", "ScopeType", "ScopeKey", "TemplateKey", "Priority", "IsActive", "EffectiveFrom", "EffectiveTo",
      "ThreadKey", "TicketId", "Audience", "MailboxProfileId", "ExternalConversationId", "RmaCaseId",
      "VendorSrNumber", "Status", "LastMessageAt", "LastInboundAt", "LastOutboundAt", "HasNewInbound", "IdempotencyKey",
      "MessageKey", "ThreadId", "Direction", "FromAddress", "Subject", "BodyPreview", "OriginalEmlUrl",
      "BodyContentUrl", "AttachmentsJson", "ArchiveStatus", "ArchiveRetryCount", "ArchiveLastError", "DeliveryStatus",
      "NotificationLogId", "InternetMessageId", "GraphImmutableId", "CurrentProviderMessageId", "InReplyTo",
      "ReferencesJson", "SentAt", "ReceivedAt", "ActorEmail", "CorrelationId",
    ].forEach((fieldName) => expect(guide).toContain(`\`${fieldName}\``));
  });

  it("pins lookup, choice, uniqueness and safety rules for manual entry", () => {
    [
      "`VendorId` (profiles)",
      "`TicketId` (threads/messages)",
      "`MailboxProfileId` (threads)",
      "`RmaCaseId` (threads)",
      "`ThreadId` (messages)",
      "`NotificationLogId` (messages)",
      "`Communication`",
      "`Received`, `Pending`, `Processing`, `Sent`, `Failed`, `DeadLetter`",
      "`ProfileKey`, `ThreadKey`, `MessageKey`, `IdempotencyKey`",
    ].forEach((rule) => expect(guide).toContain(rule));
    expect(guide).toContain("không dùng JavaScript, PowerShell");
    expect(guide).toContain("Không tạo các cột sau");
    expect(guide).toContain("CommunicationThreadId");
    expect(guide).not.toMatch(/migrateTicketCommunicationSchema|auditTicketCommunicationSchema|migrate-tkt-communication-schema|audit-tkt-communication-schema/);
  });
});
