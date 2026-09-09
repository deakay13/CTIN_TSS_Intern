import type { ITicketCommunicationMessage, ITicketCommunicationThread } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { TicketCommunicationError } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { TicketCommunicationReconciliationService } from "@features/ticketCommunication/services/TicketCommunicationReconciliationService";

function setup(status: ITicketCommunicationMessage["deliveryStatus"] = "Pending") {
  const state = {
    thread: { id: 7, version: '"t1"', threadKey: "thread-1", ticketId: 10, audience: "Customer",
      senderMailbox: "flow@example.com", status: "Active", hasNewInbound: false, idempotencyKey: "open" } as ITicketCommunicationThread,
    message: { id: 12, version: '"m1"', messageKey: "MSG-1", threadId: 7, threadKey: "thread-1", ticketId: 10,
      direction: "Outbound", fromAddress: "flow@example.com", to: [], cc: [], replyTo: [], subject: "Cập nhật",
      bodyPreview: "", attachments: [], archiveStatus: "Pending", archiveRetryCount: 0, deliveryStatus: status,
      references: [], occurredAt: "2026-09-07T00:00:00Z", idempotencyKey: " original-op ", correlationId: " original-correlation " } as ITicketCommunicationMessage,
  };
  const messages = { getByMessageKey: jest.fn(async () => ({ ...state.message })), updateDelivery: jest.fn(), create: jest.fn() };
  const threads = { getById: jest.fn(async () => state.thread), update: jest.fn() };
  const tickets = { getTicket: jest.fn().mockResolvedValue({ ticketId: 10, ticketCode: "TSS-10" }), appendCommunicationActivity: jest.fn() };
  const authorization = { can: jest.fn().mockResolvedValue(true) };
  const transport = { send: jest.fn().mockResolvedValue({ contractVersion: "1.0", outcome: "Accepted", deliveryStatus: "Processing",
    idempotencyKey: state.message.idempotencyKey, correlationId: state.message.correlationId, messageKey: "MSG-1" }) };
  const service = new TicketCommunicationReconciliationService(threads, messages, tickets, authorization, transport);
  const command = { threadId: 7, messageKey: "MSG-1", actorEmail: " Agent@Example.com " };
  const expectNoWrites = () => {
    expect(messages.create).not.toHaveBeenCalled();
    expect(messages.updateDelivery).not.toHaveBeenCalled();
    expect(threads.update).not.toHaveBeenCalled();
    expect(tickets.appendCommunicationActivity).not.toHaveBeenCalled();
  };
  return { state, messages, threads, tickets, authorization, transport, service, command, expectNoWrites };
}

describe("TicketCommunicationReconciliationService", () => {
  it.each(["Pending", "Processing"] as const)("checks %s without content or write dependencies and preserves exact original keys", async (status) => {
    const f = setup(status);
    await expect(f.service.reconcile(f.command)).resolves.toMatchObject({ deliveryStatus: "Pending", warning: expect.any(String) });
    expect(f.transport.send).toHaveBeenCalledWith({ contractVersion: "1.0", operation: "ReconcileOutbound",
      messageKey: "MSG-1", threadKey: "thread-1", audience: "Customer", senderProfileId: undefined,
      idempotencyKey: " original-op ", correlationId: " original-correlation " });
    expect(f.messages.getByMessageKey).toHaveBeenCalledTimes(2);
    expect(f.tickets.getTicket).toHaveBeenCalledWith(10, "agent@example.com");
    expect(f.state.message.deliveryStatus).toBe(status);
    f.expectNoWrites();
  });

  it("returns authorized stored Sent without invoking the transport", async () => {
    const f = setup("Sent");
    await expect(f.service.reconcile(f.command)).resolves.toEqual({ messageKey: "MSG-1", deliveryStatus: "Sent" });
    expect(f.transport.send).not.toHaveBeenCalled();
    f.expectNoWrites();
  });

  it.each([false, true])("uses stored Sent after the flow completes, including timeout=%s", async (timeout) => {
    const f = setup("Processing");
    f.transport.send.mockImplementation(async () => {
      f.state.message = { ...f.state.message, version: '"m2"', deliveryStatus: "Sent", sentAt: "2026-09-07T01:23:00Z" };
      if (timeout) throw new TicketCommunicationError("TKT_COMM_DELIVERY_UNCERTAIN", "timeout");
      return { outcome: "Sent" };
    });
    await expect(f.service.reconcile(f.command)).resolves.toMatchObject({ deliveryStatus: "Sent" });
    expect(f.state.message.sentAt).toBe("2026-09-07T01:23:00Z");
    f.expectNoWrites();
  });

  it.each(["Accepted", "Sent", "Failed"])("does not invent delivery state from transport outcome %s", async (outcome) => {
    const f = setup("Processing");
    f.transport.send.mockResolvedValue({ outcome });
    await expect(f.service.reconcile(f.command)).resolves.toMatchObject({ deliveryStatus: "Pending" });
    expect(f.state.message.deliveryStatus).toBe("Processing");
    f.expectNoWrites();
  });

  it("rereads after rejection, keeps Processing and hides raw network details", async () => {
    const f = setup("Processing");
    f.transport.send.mockRejectedValue(new Error("private URL"));
    await expect(f.service.reconcile(f.command)).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_UNCERTAIN" });
    expect(f.messages.getByMessageKey).toHaveBeenCalledTimes(2);
    expect(f.state.message.deliveryStatus).toBe("Processing");
    f.expectNoWrites();
  });

  it.each(["ticket.communication.view", "ticket.communication.retry"])("denies missing %s even when sending is permitted", async (denied) => {
    const f = setup("Sent");
    f.authorization.can.mockImplementation(async ({ action }: { action: string }) => action !== denied);
    await expect(f.service.reconcile(f.command)).rejects.toMatchObject({ code: "TKT_COMM_PERMISSION_DENIED" });
    expect(f.messages.getByMessageKey).not.toHaveBeenCalled();
    expect(f.transport.send).not.toHaveBeenCalled();
  });

  it.each(["Failed", "DeadLetter", "Received"] as const)("rejects initial %s", async (status) => {
    const f = setup(status);
    await expect(f.service.reconcile(f.command)).rejects.toMatchObject({ code: "TKT_COMM_DUPLICATE_OPERATION" });
    expect(f.transport.send).not.toHaveBeenCalled();
  });

  it.each([{ threadId: 8 }, { ticketId: 11 }, { messageKey: "other" }, { direction: "Inbound" as const }])("rejects mismatched initial identity %j", async (patch) => {
    const f = setup(); f.state.message = { ...f.state.message, ...patch };
    await expect(f.service.reconcile(f.command)).rejects.toMatchObject({ code: "TKT_COMM_THREAD_NOT_FOUND" });
    expect(f.transport.send).not.toHaveBeenCalled();
  });

  it("rejects a mismatched reread even if it claims Sent", async () => {
    const f = setup();
    f.transport.send.mockImplementation(async () => { f.state.message = { ...f.state.message, deliveryStatus: "Sent", correlationId: "other" }; });
    await expect(f.service.reconcile(f.command)).rejects.toMatchObject({ code: "TKT_COMM_CONCURRENCY_CONFLICT" });
    f.expectNoWrites();
  });

  it("forwards the stored Vendor profile", async () => {
    const f = setup();
    f.state.thread = { ...f.state.thread, audience: "Vendor", vendorId: 2, mailboxProfileId: 9 };
    await f.service.reconcile(f.command);
    expect(f.transport.send).toHaveBeenCalledWith(expect.objectContaining({ audience: "Vendor", senderProfileId: 9 }));
  });
});
