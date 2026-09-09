import type {
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationCommandTransport,
  ITicketCommunicationMessageRepository,
  ITicketCommunicationThreadRepository,
  ITicketCommunicationTicketPort,
} from "../contracts/TicketCommunicationPorts";
import type { ITicketCommunicationSendResult } from "../contracts/TicketCommunicationContracts";
import { TICKET_COMMUNICATION_ACTION_CODES, TicketCommunicationError } from "../contracts/TicketCommunicationContracts";

/** Checks existing delivery evidence. Only the flow may complete stored delivery. */
export class TicketCommunicationReconciliationService {
  public constructor(
    private readonly threads: Pick<ITicketCommunicationThreadRepository, "getById">,
    private readonly messages: Pick<ITicketCommunicationMessageRepository, "getByMessageKey">,
    private readonly tickets: Pick<ITicketCommunicationTicketPort, "getTicket">,
    private readonly authorization: ITicketCommunicationAuthorizationPort,
    private readonly transport: ITicketCommunicationCommandTransport,
  ) {}

  public async reconcile(input: {
    readonly threadId: number;
    readonly messageKey: string;
    readonly actorEmail: string;
  }): Promise<ITicketCommunicationSendResult> {
    const actorEmail = input.actorEmail.trim().toLowerCase();
    const thread = await this.threads.getById(input.threadId);
    if (!thread) throw new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", "Không tìm thấy luồng trao đổi.");
    const ticket = await this.tickets.getTicket(thread.ticketId, actorEmail);
    if (!ticket || ticket.ticketId !== thread.ticketId || !(await Promise.all([
      TICKET_COMMUNICATION_ACTION_CODES.view, TICKET_COMMUNICATION_ACTION_CODES.retry,
    ].map((action) => this.authorization.can({ actorEmail, action, ticket })))).every(Boolean)) {
      throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Bạn không có quyền kiểm tra kết quả gửi email.");
    }
    const message = await this.messages.getByMessageKey(input.messageKey);
    if (!message || message.messageKey !== input.messageKey || message.threadId !== thread.id ||
        message.ticketId !== thread.ticketId || message.direction !== "Outbound") {
      throw new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", "Không tìm thấy email có thể kiểm tra.");
    }
    if (message.deliveryStatus === "Sent") return { messageKey: message.messageKey, deliveryStatus: "Sent" };
    if (message.deliveryStatus !== "Pending" && message.deliveryStatus !== "Processing") {
      throw new TicketCommunicationError("TKT_COMM_DUPLICATE_OPERATION", "Chỉ kiểm tra email đang chờ hoặc đang xử lý.");
    }

    let transportError: unknown;
    try {
      await this.transport.send({
        contractVersion: "1.0", operation: "ReconcileOutbound",
        idempotencyKey: message.idempotencyKey, messageKey: message.messageKey,
        threadKey: thread.threadKey, audience: thread.audience,
        senderProfileId: thread.audience === "Vendor" ? thread.mailboxProfileId : undefined,
        correlationId: message.correlationId,
      });
    } catch (caught) { transportError = caught; }

    const current = await this.messages.getByMessageKey(message.messageKey);
    if (!current || current.id !== message.id || current.messageKey !== message.messageKey ||
        current.threadId !== message.threadId || current.ticketId !== message.ticketId ||
        current.threadKey !== message.threadKey || current.direction !== "Outbound" ||
        current.idempotencyKey !== message.idempotencyKey || current.correlationId !== message.correlationId) {
      throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Dữ liệu email đã thay đổi. Vui lòng tải lại lịch sử email.");
    }
    // A completed flow can win a race with an HTTP timeout or a competing check.
    if (current.deliveryStatus === "Sent") return { messageKey: current.messageKey, deliveryStatus: "Sent" };
    if (transportError) {
      if (transportError instanceof TicketCommunicationError) throw transportError;
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_UNCERTAIN", "Chưa thể kiểm tra kết quả gửi. Vui lòng thử lại.");
    }
    if (current.deliveryStatus === "Failed" || current.deliveryStatus === "DeadLetter") {
      return { messageKey: current.messageKey, deliveryStatus: "Failed", warning: "Email được ghi nhận gửi thất bại." };
    }
    return {
      messageKey: current.messageKey, deliveryStatus: "Pending",
      warning: "Chưa xác nhận được email đã gửi. Bạn có thể kiểm tra lại sau hoặc nhờ quản trị viên kiểm tra lịch sử chạy.",
    };
  }
}
