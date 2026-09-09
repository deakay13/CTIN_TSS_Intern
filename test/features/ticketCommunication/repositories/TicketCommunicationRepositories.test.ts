import {
  MESSAGE_EXPAND,
  MESSAGE_SELECT,
  THREAD_EXPAND,
  THREAD_SELECT,
} from "@features/ticketCommunication/config/ticketCommunicationSharePointSchema";
import { mapCommunicationMessage, mapCommunicationThread } from "@features/ticketCommunication/repositories/TicketCommunicationMapper";
import { TicketCommunicationQueryBuilder } from "@features/ticketCommunication/repositories/TicketCommunicationQueryBuilder";
import {
  serializeArchivePatch,
  serializeMessageCreate,
  serializeThreadCreate,
} from "@features/ticketCommunication/repositories/TicketCommunicationSerializer";
import { SharePointCommunicationArchiveRepository } from "@features/ticketCommunication/repositories/SharePointCommunicationArchiveRepository";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

describe("Ticket Communication SharePoint contract", () => {
  it("selects and expands child properties for every lookup read", () => {
    expect(THREAD_SELECT).toEqual(expect.arrayContaining(["TicketId/Id", "VendorId/Id", "MailboxProfileId/Id", "RmaCaseId/Id"]));
    expect(THREAD_EXPAND).toEqual(expect.arrayContaining(["TicketId", "VendorId", "MailboxProfileId", "RmaCaseId"]));
    expect(MESSAGE_SELECT).toEqual(expect.arrayContaining(["ThreadId/Id", "ThreadId/ThreadKey", "TicketId/Id", "NotificationLogId/Id"]));
    expect(MESSAGE_EXPAND).toEqual(expect.arrayContaining(["ThreadId", "TicketId", "NotificationLogId"]));
  });

  it("serializes lookup writes through FieldNameId and stores metadata JSON only", () => {
    const thread = serializeThreadCreate({
      threadKey: "TKT-1-VENDOR", ticketId: 1, audience: "Vendor", vendorId: 8, mailboxProfileId: 3,
      senderMailbox: "noc@ctin.vn", rmaCaseId: 20, status: "Draft", idempotencyKey: "open",
    });
    expect(thread).toMatchObject({ TicketIdId: 1, VendorIdId: 8, MailboxProfileIdId: 3, RmaCaseIdId: 20 });
    expect(thread).not.toHaveProperty("TicketId");
    const message = serializeMessageCreate({
      messageKey: "MSG-1", threadId: 2, ticketId: 1, direction: "Outbound", fromAddress: "NOC@CTIN.VN",
      to: [{ address: "vendor@example.com", source: "Profile" }], cc: [], replyTo: [], subject: "Subject",
      bodyPreview: "Preview", archiveStatus: "Pending", deliveryStatus: "Pending", references: [], occurredAt: "2026-09-02T00:00:00.000Z",
      correlationId: "corr", idempotencyKey: "send",
    });
    expect(message).toMatchObject({ ThreadIdId: 2, TicketIdId: 1, FromAddress: "noc@ctin.vn", SentAt: null });
    expect(message).not.toHaveProperty("BodyHtml");
    expect(message).not.toHaveProperty("AttachmentContent");
  });

  it("serializes archive hyperlinks as SharePoint URL field values", () => {
    expect(serializeArchivePatch({
      id: 1,
      expectedVersion: "1",
      archiveStatus: "Succeeded",
      originalEmlUrl: " /sites/tss/archive/original.eml ",
      bodyContentUrl: "/sites/tss/archive/body.html",
      attachments: [],
      archiveRetryCount: 0,
    })).toMatchObject({
      OriginalEmlUrl: { Url: "/sites/tss/archive/original.eml", Description: "/sites/tss/archive/original.eml" },
      BodyContentUrl: { Url: "/sites/tss/archive/body.html", Description: "/sites/tss/archive/body.html" },
    });

    expect(serializeArchivePatch({
      id: 1,
      expectedVersion: "1",
      archiveStatus: "Failed",
      attachments: [],
      archiveRetryCount: 0,
    })).toMatchObject({ OriginalEmlUrl: null, BodyContentUrl: null });
  });

  it("maps strict Customer/Vendor shapes and rejects corrupted recipient JSON", () => {
    const base = {
      Id: 1, OData__UIVersionString: "1.0", ThreadKey: "TKT-1", TicketId: { Id: 10 },
      SenderMailbox: "flow.erp@ctin.vn", Status: "Active", HasNewInbound: false, IdempotencyKey: "open",
    };
    expect(mapCommunicationThread({ ...base, Audience: "Customer" }).audience).toBe("Customer");
    expect(() => mapCommunicationThread({ ...base, Audience: "Customer", VendorId: { Id: 8 } })).toThrow();
    expect(() => mapCommunicationMessage({
      Id: 1, OData__UIVersionString: "1.0", MessageKey: "MSG", ThreadId: { Id: 2, ThreadKey: "TH" }, TicketId: { Id: 10 },
      Direction: "Inbound", FromAddress: "from@example.com", ToRecipientsJson: "not-json", Subject: "Reply",
      ArchiveStatus: "Pending", DeliveryStatus: "Received", ReceivedAt: "2026-09-02T00:00:00.000Z", CorrelationId: "corr", IdempotencyKey: "in",
    })).toThrow();
  });

  it("escapes OData strings, never emits ne and clamps pages", () => {
    const query = new TicketCommunicationQueryBuilder();
    expect(query.byText("ThreadKey", "a'b")).toBe("ThreadKey eq 'a''b'");
    expect(query.pageSize(5000)).toBe(200);
    expect(query.and(query.byNumberLookup("TicketId", 10), "Audience eq 'Vendor'")).not.toMatch(/\bne\b/);
  });

  it("resolves only archive URLs inside the authorized message folder", async () => {
    const archive = new SharePointCommunicationArchiveRepository({} as WebPartContext, "https://tenant.example/sites/tss");
    const input = {
      actorEmail: "agent@ctin.vn", ticketId: 10, ticketCode: "TSS-10",
      threadKey: "TKT-10-VENDOR", messageKey: "MSG-1",
    };
    await expect(archive.resolveAuthorizedUrl({ ...input, url: "/sites/tss/TSS_TicketCommunicationArchive/ticket/TSS-10/thread/TKT-10-VENDOR/message/MSG-1/body.html" }))
      .resolves.toContain("/message/MSG-1/body.html");
    await expect(archive.resolveAuthorizedUrl({ ...input, url: "/sites/tss/TSS_TicketCommunicationArchive/ticket/TSS-11/thread/TKT-11-VENDOR/message/MSG-2/body.html" }))
      .resolves.toBeUndefined();
  });
});
