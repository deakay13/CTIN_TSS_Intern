import type {
  ITicketCommunicationArchivePort,
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationCommandTransport,
  ITicketCommunicationNotificationPort,
  ITicketCommunicationTicketPort,
} from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import {
  InMemoryCommunicationMessageRepository,
  InMemoryCommunicationThreadRepository,
  InMemoryVendorCommunicationProfileRepository,
} from "@features/ticketCommunication/repositories/mock/InMemoryTicketCommunicationRepositories";
import { TicketCommunicationMessageService } from "@features/ticketCommunication/services/TicketCommunicationMessageService";
import { TicketCommunicationError, type ISendTicketCommunicationCommand } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";

describe("TicketCommunicationMessageService", () => {
  const setup = async () => {
    const threads = new InMemoryCommunicationThreadRepository();
    const messages = new InMemoryCommunicationMessageRepository();
    const profiles = new InMemoryVendorCommunicationProfileRepository();
    const thread = await threads.create({
      threadKey: "TKT-10-CUSTOMER", ticketId: 10, audience: "Customer", senderMailbox: "flow.erp@ctin.vn",
      status: "Draft", idempotencyKey: "open-customer",
    });
    const tickets: ITicketCommunicationTicketPort = {
      getTicket: jest.fn().mockResolvedValue({ ticketId: 10, ticketCode: "TSS-10", requesterEmail: "customer@example.com", customerDomains: ["example.com"] }),
      appendCommunicationActivity: jest.fn().mockResolvedValue(undefined),
    };
    const authorization: ITicketCommunicationAuthorizationPort = { can: jest.fn().mockResolvedValue(true) };
    const archive: ITicketCommunicationArchivePort = {
      archiveOutbound: jest.fn().mockResolvedValue({ bodyContentUrl: "/TSS_TicketCommunicationArchive/body.html", attachments: [] }),
      resolveAuthorizedUrl: jest.fn(async (input) => input.url),
    };
    const notifications: ITicketCommunicationNotificationPort = { enqueueOutbound: jest.fn().mockResolvedValue({ id: 7, created: true }) };
    const transport: ITicketCommunicationCommandTransport = {
      send: jest.fn().mockResolvedValue({ contractVersion: "1.0", idempotencyKey: "send-1", outcome: "Sent", correlationId: "send-1" }),
    };
    const service = new TicketCommunicationMessageService(threads, messages, profiles, tickets, authorization, archive, notifications, transport, () => "2026-09-02T00:00:00.000Z");
    return { service, thread, transport, messages, tickets, authorization, archive, notifications };
  };

  it("reserves one Message and one transport call for the same operation", async () => {
    const { service, thread, transport } = await setup();
    const command: ISendTicketCommunicationCommand = {
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-1",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Đã xử lý</p>", attachments: [],
    };
    const first = await service.send(command);
    const duplicate = await service.send(command);
    expect(first).toEqual({ messageKey: duplicate.messageKey, deliveryStatus: "Sent", warning: undefined });
    expect(transport.send).toHaveBeenCalledTimes(1);
  });

  it("keeps a persisted message and returns a warning when archive fails", async () => {
    const { service, thread, messages, archive } = await setup();
    (archive.archiveOutbound as jest.Mock).mockRejectedValueOnce(new Error("archive unavailable"));
    const result = await service.send({
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-archive-fail",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Nội dung</p>", attachments: [],
    });
    expect(result.deliveryStatus).toBe("Failed");
    expect(await messages.getByIdempotencyKey("send-archive-fail")).toMatchObject({ archiveStatus: "Failed", deliveryStatus: "Failed" });
  });

  it("marks a known pre-dispatch outbox failure as retryable", async () => {
    const { service, thread, messages, notifications, transport } = await setup();
    (notifications.enqueueOutbound as jest.Mock).mockRejectedValueOnce(new Error("outbox unavailable"));
    const result = await service.send({
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-outbox-fail",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Nội dung</p>", attachments: [],
    });
    expect(result).toMatchObject({ deliveryStatus: "Failed" });
    expect(await messages.getByIdempotencyKey("send-outbox-fail")).toMatchObject({ deliveryStatus: "Failed" });
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("keeps an uncertain transport result pending to prevent an unsafe resend", async () => {
    const { service, thread, messages, transport } = await setup();
    (transport.send as jest.Mock).mockRejectedValueOnce(new TicketCommunicationError(
      "TKT_COMM_DELIVERY_UNCERTAIN", "timeout",
    ));
    const result = await service.send({
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-uncertain",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Nội dung</p>", attachments: [],
    });
    expect(result).toMatchObject({ deliveryStatus: "Pending" });
    expect(await messages.getByIdempotencyKey("send-uncertain")).toMatchObject({ deliveryStatus: "Pending", notificationLogId: 7 });
  });

  it("reconciles the stored delivery result when an ETag update races", async () => {
    const { service, thread, messages } = await setup();
    const updateDelivery = messages.updateDelivery.bind(messages);
    jest.spyOn(messages, "updateDelivery").mockImplementationOnce(async (input) => {
      await updateDelivery(input);
      throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "concurrent delivery update");
    });

    const result = await service.send({
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-racing-etag",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Nội dung</p>", attachments: [],
    });

    expect(result).toMatchObject({ deliveryStatus: "Sent" });
    expect(await messages.getByIdempotencyKey("send-racing-etag")).toMatchObject({ deliveryStatus: "Sent" });
  });

  it("rechecks authorization before returning an idempotent duplicate", async () => {
    const { service, thread, transport, authorization } = await setup();
    const command: ISendTicketCommunicationCommand = {
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-secure-duplicate",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Đã xử lý</p>", attachments: [],
    };
    await service.send(command);
    (authorization.can as jest.Mock).mockResolvedValue(false);

    await expect(service.send(command)).rejects.toMatchObject({ code: "TKT_COMM_PERMISSION_DENIED" });
    expect(transport.send).toHaveBeenCalledTimes(1);
  });

  it("rejects empty content before reserving a Message", async () => {
    const { service, thread, messages, transport } = await setup();

    await expect(service.send({
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-empty",
      to: ["customer@example.com"], cc: [], subject: " ", bodyHtml: "<script>alert(1)</script>", attachments: [],
    })).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
    await expect(messages.getByIdempotencyKey("send-empty")).resolves.toBeUndefined();
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("does not retry an outbound message already marked Sent", async () => {
    const { service, thread, transport } = await setup();
    const sent = await service.send({
      threadId: thread.id, expectedThreadVersion: thread.version, actorEmail: "agent@ctin.vn", operationKey: "send-complete",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Đã xử lý</p>", attachments: [],
    });

    await expect(service.retry({
      threadId: thread.id, actorEmail: "agent@ctin.vn", operationKey: "retry-complete", messageKey: sent.messageKey,
    })).rejects.toMatchObject({ code: "TKT_COMM_DUPLICATE_OPERATION" });
    expect(transport.send).toHaveBeenCalledTimes(1);
  });
});
