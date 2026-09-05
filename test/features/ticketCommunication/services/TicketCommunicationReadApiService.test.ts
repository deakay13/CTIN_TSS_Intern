import type {
  ITicketCommunicationArchivePort,
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationTicketPort,
} from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import {
  InMemoryCommunicationMessageRepository,
  InMemoryCommunicationThreadRepository,
} from "@features/ticketCommunication/repositories/mock/InMemoryTicketCommunicationRepositories";
import { TicketCommunicationReadApiService } from "@features/ticketCommunication/services/TicketCommunicationReadApiService";

describe("TicketCommunicationReadApiService", () => {
  it("returns only authorized Vendor thread evidence", async () => {
    const threads = new InMemoryCommunicationThreadRepository();
    const messages = new InMemoryCommunicationMessageRepository();
    const thread = await threads.create({
      threadKey: "TKT-10-VENDOR", ticketId: 10, audience: "Vendor", vendorId: 8, mailboxProfileId: 3,
      senderMailbox: "noc@ctin.vn", rmaCaseId: 20, status: "Active", idempotencyKey: "open",
    });
    let message = await messages.create({
      messageKey: "MSG-1", threadId: thread.id, ticketId: 10, direction: "Outbound", fromAddress: "noc@ctin.vn",
      to: [{ address: "tac@vendor.example", source: "Profile" }], cc: [], replyTo: [], subject: "SR 1", bodyPreview: "Nội dung",
      archiveStatus: "Pending", deliveryStatus: "Sent", references: [], occurredAt: "2026-09-02T00:00:00.000Z",
      correlationId: "corr", idempotencyKey: "send",
    });
    message = await messages.updateArchive({
      id: message.id, expectedVersion: message.version, archiveStatus: "Succeeded", bodyContentUrl: "/TSS_TicketCommunicationArchive/body.html",
      attachments: [{ attachmentKey: "A1", fileName: "evidence.pdf", size: 10, url: "/TSS_TicketCommunicationArchive/evidence.pdf", archiveStatus: "Succeeded" }], archiveRetryCount: 0,
    });
    const tickets: ITicketCommunicationTicketPort = { getTicket: jest.fn().mockResolvedValue({ ticketId: 10, ticketCode: "TSS-10" }), appendCommunicationActivity: jest.fn() };
    const authorization: ITicketCommunicationAuthorizationPort = { can: jest.fn().mockResolvedValue(true) };
    const archive: ITicketCommunicationArchivePort = { archiveOutbound: jest.fn(), resolveAuthorizedUrl: jest.fn(async (input) => input.url) };
    const api = new TicketCommunicationReadApiService(threads, messages, tickets, authorization, archive, (ticketId, key) => `#/tickets/${ticketId}?thread=${key}`);
    await expect(api.getVendorThreadByRmaCaseId({ rmaCaseId: 20, ticketId: 10, actorEmail: "agent@ctin.vn" }))
      .resolves.toMatchObject({ state: "Available", thread: { threadKey: "TKT-10-VENDOR", rmaCaseId: 20 } });
    await expect(api.listVendorEvidence({ rmaCaseId: 20, ticketId: 10, actorEmail: "agent@ctin.vn" }))
      .resolves.toHaveLength(2);
  });

  it("returns Forbidden without thread metadata when access is denied", async () => {
    const tickets: ITicketCommunicationTicketPort = { getTicket: jest.fn().mockResolvedValue({ ticketId: 10, ticketCode: "TSS-10" }), appendCommunicationActivity: jest.fn() };
    const api = new TicketCommunicationReadApiService(
      new InMemoryCommunicationThreadRepository(), new InMemoryCommunicationMessageRepository(), tickets,
      { can: jest.fn().mockResolvedValue(false) }, { archiveOutbound: jest.fn(), resolveAuthorizedUrl: jest.fn() }, jest.fn(),
    );
    await expect(api.getVendorThreadByRmaCaseId({ rmaCaseId: 20, ticketId: 10, actorEmail: "nope@ctin.vn" })).resolves.toEqual({ state: "Forbidden" });
  });
});
