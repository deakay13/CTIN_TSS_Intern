import type {
  IRmaCommunicationLinkPort,
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationThreadRepository,
  ITicketCommunicationTicketPort,
  IVendorCommunicationProfileRepository,
} from "../contracts/TicketCommunicationPorts";
import type {
  ILinkVendorThreadToRmaCommand,
  IOpenCustomerThreadCommand,
  IOpenVendorThreadCommand,
  ITicketCommunicationThread,
  ITicketCommunicationTicketSnapshot,
} from "../contracts/TicketCommunicationContracts";
import {
  TICKET_COMMUNICATION_ACTION_CODES,
  TicketCommunicationError,
} from "../contracts/TicketCommunicationContracts";
import { CommunicationThreadPolicy } from "../policies/CommunicationThreadPolicy";
import { VendorProfileResolutionPolicy } from "../policies/VendorProfileResolutionPolicy";

export class TicketCommunicationThreadService {
  private readonly policy = new CommunicationThreadPolicy();
  private readonly profileResolution = new VendorProfileResolutionPolicy();

  public constructor(
    private readonly threads: ITicketCommunicationThreadRepository,
    private readonly profiles: IVendorCommunicationProfileRepository,
    private readonly tickets: ITicketCommunicationTicketPort,
    private readonly authorization: ITicketCommunicationAuthorizationPort,
    private readonly customerMailbox: string,
    private readonly rma?: IRmaCommunicationLinkPort,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  public async openCustomer(command: IOpenCustomerThreadCommand): Promise<ITicketCommunicationThread> {
    const ticket = await this.requireTicket(command.ticketId, command.actorEmail);
    await this.requirePermission(command.actorEmail, TICKET_COMMUNICATION_ACTION_CODES.customerSend, ticket);
    const duplicate = await this.threads.getCustomerByTicketId(command.ticketId);
    if (duplicate) return duplicate;
    const mailbox = this.email(this.customerMailbox);
    return this.threads.create({
      threadKey: `TKT-${ticket.ticketId}-CUSTOMER`,
      ticketId: ticket.ticketId,
      audience: "Customer",
      senderMailbox: mailbox,
      status: "Draft",
      idempotencyKey: command.operationKey,
    });
  }

  public async openVendor(command: IOpenVendorThreadCommand): Promise<ITicketCommunicationThread> {
    const ticket = await this.requireTicket(command.ticketId, command.actorEmail);
    await this.requirePermission(command.actorEmail, TICKET_COMMUNICATION_ACTION_CODES.vendorOpenCase, ticket);
    const profile = await this.profiles.getById(command.mailboxProfileId);
    const resolution = profile ? this.profileResolution.resolve([profile], ticket, this.now()) : { state: "NotFound" as const };
    if (!profile || ticket.vendorId !== command.vendorId || profile.vendorId !== command.vendorId || resolution.state !== "Resolved") {
      throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Không tìm thấy cấu hình email hãng phù hợp.");
    }
    return this.threads.create({
      threadKey: `TKT-${ticket.ticketId}-VENDOR-${command.vendorId}-${this.key(command.operationKey)}`,
      ticketId: ticket.ticketId,
      audience: "Vendor",
      vendorId: command.vendorId,
      mailboxProfileId: profile.id,
      senderMailbox: this.email(profile.senderMailbox),
      vendorSrNumber: command.initialVendorSrNumber,
      status: "Draft",
      idempotencyKey: command.operationKey,
    });
  }

  public async linkVendorToRma(command: ILinkVendorThreadToRmaCommand): Promise<ITicketCommunicationThread> {
    const thread = await this.requireThread(command.threadId);
    const ticket = await this.requireTicket(thread.ticketId, command.actorEmail);
    await this.requirePermission(command.actorEmail, TICKET_COMMUNICATION_ACTION_CODES.linkRma, ticket);
    this.policy.assertRmaLink(thread, ticket.ticketId, command.rmaCaseId);
    if (!this.rma || !await this.rma.validateLink({ rmaCaseId: command.rmaCaseId, ticketId: ticket.ticketId, actorEmail: command.actorEmail })) {
      throw new TicketCommunicationError("TKT_COMM_RMA_MISMATCH", "RMA không tồn tại, không cùng phiếu hoặc người dùng không có quyền.");
    }
    return this.threads.update({
      id: thread.id,
      expectedVersion: command.expectedVersion,
      rmaCaseId: command.rmaCaseId,
      vendorSrNumber: command.confirmedVendorSrNumber || thread.vendorSrNumber,
    });
  }

  public async close(input: {
    readonly threadId: number;
    readonly actorEmail: string;
    readonly expectedVersion: string;
    readonly reason: string;
    readonly operationKey: string;
  }): Promise<ITicketCommunicationThread> {
    const thread = await this.requireThread(input.threadId);
    const ticket = await this.requireTicket(thread.ticketId, input.actorEmail);
    const action = thread.audience === "Customer" ? TICKET_COMMUNICATION_ACTION_CODES.customerSend : TICKET_COMMUNICATION_ACTION_CODES.vendorSend;
    await this.requirePermission(input.actorEmail, action, ticket);
    if (!input.reason.trim() || !input.operationKey.trim()) throw new Error("Cần lý do và khóa thao tác để đóng luồng.");
    return this.threads.update({ id: thread.id, expectedVersion: input.expectedVersion, status: "Closed" });
  }

  public async markRead(input: {
    readonly threadId: number;
    readonly actorEmail: string;
    readonly expectedVersion: string;
  }): Promise<ITicketCommunicationThread> {
    const thread = await this.requireThread(input.threadId);
    const ticket = await this.requireTicket(thread.ticketId, input.actorEmail);
    await this.requirePermission(input.actorEmail, TICKET_COMMUNICATION_ACTION_CODES.view, ticket);
    if (!thread.hasNewInbound) return thread;
    if (thread.version !== input.expectedVersion) {
      throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Luồng có phản hồi mới hơn; trạng thái chưa đọc được giữ lại.");
    }
    return this.threads.update({ id: thread.id, expectedVersion: thread.version, hasNewInbound: false });
  }

  private async requireThread(id: number): Promise<ITicketCommunicationThread> {
    const thread = await this.threads.getById(id);
    if (!thread) throw new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", "Không tìm thấy luồng trao đổi.");
    return thread;
  }

  private async requireTicket(ticketId: number, actorEmail: string): Promise<ITicketCommunicationTicketSnapshot> {
    const ticket = await this.tickets.getTicket(ticketId, actorEmail.trim().toLowerCase());
    if (!ticket) throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Không có quyền truy cập phiếu.");
    return ticket;
  }

  private async requirePermission(actorEmail: string, action: Parameters<ITicketCommunicationAuthorizationPort["can"]>[0]["action"], ticket: ITicketCommunicationTicketSnapshot): Promise<void> {
    if (!await this.authorization.can({ actorEmail: actorEmail.trim().toLowerCase(), action, ticket })) {
      throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Bạn không có quyền thực hiện thao tác trao đổi này.");
    }
  }

  private email(value: string): string {
    const normalized = value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Mailbox gửi chưa được cấu hình hợp lệ.");
    return normalized;
  }

  private key(value: string): string {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
    return (hash >>> 0).toString(36).toUpperCase();
  }
}
