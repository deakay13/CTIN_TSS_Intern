import type {
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationTicketPort,
} from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import {
  InMemoryCommunicationThreadRepository,
  InMemoryVendorCommunicationProfileRepository,
} from "@features/ticketCommunication/repositories/mock/InMemoryTicketCommunicationRepositories";
import { TicketCommunicationThreadService } from "@features/ticketCommunication/services/TicketCommunicationThreadService";

describe("TicketCommunicationThreadService", () => {
  const ticket = { ticketId: 10, ticketCode: "TSS-10", requesterEmail: "customer@example.com", vendorId: 8 };
  const tickets: ITicketCommunicationTicketPort = {
    getTicket: jest.fn().mockResolvedValue(ticket),
    appendCommunicationActivity: jest.fn(),
  };
  const allow: ITicketCommunicationAuthorizationPort = { can: jest.fn().mockResolvedValue(true) };

  it("opens one idempotent Customer thread with configured mailbox", async () => {
    const threads = new InMemoryCommunicationThreadRepository();
    const service = new TicketCommunicationThreadService(threads, new InMemoryVendorCommunicationProfileRepository(), tickets, allow, "Flow.ERP@ctin.vn");
    const first = await service.openCustomer({ ticketId: 10, actorEmail: "Agent@ctin.vn", operationKey: "open-customer" });
    const second = await service.openCustomer({ ticketId: 10, actorEmail: "agent@ctin.vn", operationKey: "another-key" });
    expect(second.id).toBe(first.id);
    expect(first).toMatchObject({ audience: "Customer", senderMailbox: "flow.erp@ctin.vn" });
  });

  it("uses the approved profile mailbox for Vendor threads", async () => {
    const threads = new InMemoryCommunicationThreadRepository();
    const profiles = new InMemoryVendorCommunicationProfileRepository();
    const saved = await profiles.save({
      profileKey: "CISCO", profileName: "CISCO", vendorId: 8,
      to: [{ address: "tac@cisco.example", source: "Profile" }], cc: [], replyTo: [],
      senderMailbox: "NOC.HCM@ctin.vn", scopeType: "Global", priority: 1, isActive: true,
    });
    const service = new TicketCommunicationThreadService(threads, profiles, tickets, allow, "flow.erp@ctin.vn");
    const thread = await service.openVendor({ ticketId: 10, vendorId: 8, mailboxProfileId: saved.id, actorEmail: "agent@ctin.vn", operationKey: "open-vendor" });
    expect(thread).toMatchObject({ audience: "Vendor", vendorId: 8, mailboxProfileId: saved.id, senderMailbox: "noc.hcm@ctin.vn" });
  });

  it("fails closed when authorization denies the mutation", async () => {
    const deny: ITicketCommunicationAuthorizationPort = { can: jest.fn().mockResolvedValue(false) };
    const service = new TicketCommunicationThreadService(new InMemoryCommunicationThreadRepository(), new InMemoryVendorCommunicationProfileRepository(), tickets, deny, "flow.erp@ctin.vn");
    await expect(service.openCustomer({ ticketId: 10, actorEmail: "agent@ctin.vn", operationKey: "open" })).rejects.toMatchObject({ code: "TKT_COMM_PERMISSION_DENIED" });
  });

  it("rechecks authorization before returning an existing Customer thread", async () => {
    const threads = new InMemoryCommunicationThreadRepository();
    const profiles = new InMemoryVendorCommunicationProfileRepository();
    const allowed = new TicketCommunicationThreadService(threads, profiles, tickets, allow, "flow.erp@ctin.vn");
    await allowed.openCustomer({ ticketId: 10, actorEmail: "agent@ctin.vn", operationKey: "open" });
    const denied = new TicketCommunicationThreadService(
      threads,
      profiles,
      tickets,
      { can: jest.fn().mockResolvedValue(false) },
      "flow.erp@ctin.vn",
    );

    await expect(denied.openCustomer({ ticketId: 10, actorEmail: "other@ctin.vn", operationKey: "open-other" }))
      .rejects.toMatchObject({ code: "TKT_COMM_PERMISSION_DENIED" });
  });

  it("rejects a Vendor/profile that does not match the Ticket Vendor", async () => {
    const profiles = new InMemoryVendorCommunicationProfileRepository();
    const saved = await profiles.save({
      profileKey: "OTHER", profileName: "Other Vendor", vendorId: 9,
      to: [{ address: "tac@other.example", source: "Profile" }], cc: [], replyTo: [],
      senderMailbox: "noc@ctin.vn", scopeType: "Global", priority: 1, isActive: true,
    });
    const service = new TicketCommunicationThreadService(
      new InMemoryCommunicationThreadRepository(), profiles, tickets, allow, "flow.erp@ctin.vn",
    );

    await expect(service.openVendor({
      ticketId: 10, vendorId: 9, mailboxProfileId: saved.id, actorEmail: "agent@ctin.vn", operationKey: "open-other",
    })).rejects.toMatchObject({ code: "TKT_COMM_PROFILE_NOT_FOUND" });
  });

  it("clears HasNewInbound only at the version the actor actually viewed", async () => {
    const threads = new InMemoryCommunicationThreadRepository();
    const opened = await threads.create({
      threadKey: "TKT-10-CUSTOMER", ticketId: 10, audience: "Customer",
      senderMailbox: "flow.erp@ctin.vn", status: "Active", idempotencyKey: "open-read",
    });
    const unread = await threads.update({ id: opened.id, expectedVersion: opened.version, hasNewInbound: true });
    const service = new TicketCommunicationThreadService(
      threads, new InMemoryVendorCommunicationProfileRepository(), tickets, allow, "flow.erp@ctin.vn",
    );

    const read = await service.markRead({ threadId: unread.id, actorEmail: "agent@ctin.vn", expectedVersion: unread.version });
    expect(read).toMatchObject({ hasNewInbound: false });
    await threads.update({ id: read.id, expectedVersion: read.version, hasNewInbound: true });
    await expect(service.markRead({ threadId: unread.id, actorEmail: "agent@ctin.vn", expectedVersion: unread.version }))
      .rejects.toMatchObject({ code: "TKT_COMM_CONCURRENCY_CONFLICT" });
  });
});
