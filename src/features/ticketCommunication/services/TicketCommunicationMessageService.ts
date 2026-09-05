import type {
  ITicketCommunicationArchivePort,
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationCommandTransport,
  ITicketCommunicationMessageRepository,
  ITicketCommunicationNotificationPort,
  ITicketCommunicationThreadRepository,
  ITicketCommunicationTicketPort,
  IVendorCommunicationProfileRepository,
} from "../contracts/TicketCommunicationPorts";
import type {
  ICommunicationAddress,
  ISendTicketCommunicationCommand,
  ITicketCommunicationMessage,
  ITicketCommunicationSendResult,
  ITicketCommunicationThread,
  ITicketCommunicationTicketSnapshot,
  ITicketCommunicationTransportResult,
  IUpdateCommunicationDeliveryRecord,
  IVendorCommunicationProfile,
} from "../contracts/TicketCommunicationContracts";
import {
  TICKET_COMMUNICATION_ACTION_CODES,
  TicketCommunicationError,
} from "../contracts/TicketCommunicationContracts";
import { CommunicationArtifactPolicy } from "../policies/CommunicationArtifactPolicy";
import { CommunicationRecipientPolicy } from "../policies/CommunicationRecipientPolicy";
import { CommunicationThreadPolicy } from "../policies/CommunicationThreadPolicy";
import { VendorProfileResolutionPolicy } from "../policies/VendorProfileResolutionPolicy";

export class TicketCommunicationMessageService {
  private readonly recipientPolicy = new CommunicationRecipientPolicy();
  private readonly threadPolicy = new CommunicationThreadPolicy();
  private readonly artifactPolicy = new CommunicationArtifactPolicy();
  private readonly profileResolution = new VendorProfileResolutionPolicy();

  public constructor(
    private readonly threads: ITicketCommunicationThreadRepository,
    private readonly messages: ITicketCommunicationMessageRepository,
    private readonly profiles: IVendorCommunicationProfileRepository,
    private readonly tickets: ITicketCommunicationTicketPort,
    private readonly authorization: ITicketCommunicationAuthorizationPort,
    private readonly archive: ITicketCommunicationArchivePort,
    private readonly notifications: ITicketCommunicationNotificationPort,
    private readonly transport: ITicketCommunicationCommandTransport,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  public async send(command: ISendTicketCommunicationCommand): Promise<ITicketCommunicationSendResult> {
    if (!command.operationKey.trim()) {
      throw new TicketCommunicationError("TKT_COMM_DUPLICATE_OPERATION", "Thiếu khóa chống gửi trùng email.");
    }
    const thread = await this.requireThread(command.threadId);
    const ticket = await this.requireTicket(thread.ticketId, command.actorEmail);
    await this.requireSendPermission(thread, ticket, command.actorEmail);
    const duplicate = await this.messages.getByIdempotencyKey(command.operationKey);
    if (duplicate) {
      if (duplicate.threadId !== thread.id) {
        throw new TicketCommunicationError("TKT_COMM_DUPLICATE_OPERATION", "Khóa gửi email đã được dùng cho luồng khác.");
      }
      return this.result(duplicate);
    }
    if (thread.version !== command.expectedThreadVersion) this.concurrency();
    this.threadPolicy.assertCanSend(thread);
    if (!command.subject.trim() || command.subject.trim().length > 255 || !this.preview(command.bodyHtml)) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Tiêu đề và nội dung email là bắt buộc; tiêu đề tối đa 255 ký tự.");
    }
    const profile = thread.audience === "Vendor" ? await this.requireProfile(thread, ticket) : undefined;
    const addresses = await this.validateRecipients(thread, ticket, profile, command.to, command.cc);
    command.attachments.forEach((attachment) => this.artifactPolicy.assertUpload(attachment.fileName, attachment.size));
    const occurredAt = this.now();
    const messageKey = `MSG-${this.key(command.operationKey)}`;
    let message = await this.messages.create({
      messageKey,
      threadId: thread.id,
      ticketId: thread.ticketId,
      direction: "Outbound",
      fromAddress: thread.senderMailbox,
      to: addresses.to,
      cc: addresses.cc,
      replyTo: profile?.replyTo || [],
      subject: command.subject.trim(),
      bodyPreview: this.preview(command.bodyHtml),
      archiveStatus: "Pending",
      deliveryStatus: "Pending",
      references: [],
      occurredAt,
      actorEmail: command.actorEmail.trim().toLowerCase(),
      correlationId: command.operationKey,
      idempotencyKey: command.operationKey,
    });

    let warning = addresses.warnings.join(" ") || undefined;
    try {
      const archived = await this.archive.archiveOutbound({
        ticketCode: ticket.ticketCode,
        threadKey: thread.threadKey,
        messageKey,
        bodyHtml: this.sanitizeHtml(command.bodyHtml),
        attachments: command.attachments,
      });
      message = await this.messages.updateArchive({
        id: message.id,
        expectedVersion: message.version,
        archiveStatus: archived.warning ? "Failed" : "Succeeded",
        bodyContentUrl: archived.bodyContentUrl,
        attachments: archived.attachments,
        archiveRetryCount: 0,
        archiveLastError: archived.warning,
      });
      warning = [warning, archived.warning].filter(Boolean).join(" ") || undefined;
    } catch {
      message = await this.messages.updateArchive({
        id: message.id,
        expectedVersion: message.version,
        archiveStatus: "Failed",
        attachments: [],
        archiveRetryCount: 0,
        archiveLastError: "Không thể lưu nội dung email.",
      });
      return this.failDelivery(thread, ticket, message, "Email chưa được gửi vì không thể lưu nội dung an toàn.");
    }

    if (!message.bodyContentUrl) return this.failDelivery(thread, ticket, message, "Email chưa được gửi vì thiếu nội dung đã lưu trữ.");
    let outbox: { readonly id: number; readonly created: boolean };
    try {
      outbox = await this.notifications.enqueueOutbound({
        messageKey,
        ticketId: thread.ticketId,
        senderMailbox: thread.senderMailbox,
        profileId: thread.audience === "Vendor" ? thread.mailboxProfileId : undefined,
        to: message.to.map((item) => item.address),
        cc: message.cc.map((item) => item.address),
        correlationId: message.correlationId,
      });
    } catch {
      return this.failDelivery(thread, ticket, message, "Email chưa được gửi vì không thể tạo hàng đợi gửi.");
    }
    let transported: ITicketCommunicationTransportResult;
    try {
      transported = await this.transport.send({
        contractVersion: "1.0",
        operation: "SendOutbound",
        idempotencyKey: command.operationKey,
        messageKey,
        threadKey: thread.threadKey,
        audience: thread.audience,
        senderProfileId: thread.audience === "Vendor" ? thread.mailboxProfileId : undefined,
        correlationId: message.correlationId,
      });
    } catch (caught) {
      if (!(caught instanceof TicketCommunicationError) || caught.code === "TKT_COMM_DELIVERY_UNCERTAIN") {
        message = await this.persistDelivery(message, { deliveryStatus: "Pending", notificationLogId: outbox.id });
        await this.afterSend(thread, ticket, message).catch(() => undefined);
        const result = this.result(message);
        return {
          ...result,
          warning: result.deliveryStatus === "Pending"
            ? "Chưa xác định kết quả gửi email; hệ thống phải đối soát trước khi cho phép gửi lại."
            : undefined,
        };
      }
      return this.failDelivery(thread, ticket, message, caught.message, outbox.id);
    }
    const deliveryStatus = transported.outcome === "Sent" ? "Sent" : transported.outcome === "Accepted" ? "Pending" : "Failed";
    message = await this.persistDelivery(message, {
      deliveryStatus, notificationLogId: outbox.id, sentAt: deliveryStatus === "Sent" ? this.now() : undefined,
    });
    await this.afterSend(thread, ticket, message).catch(() => undefined);
    const finalResult = this.result(message);
    return { ...finalResult, warning: finalResult.deliveryStatus === "Failed" ? "Không thể gửi email. Có thể thử lại cùng thông điệp." : warning };
  }

  public async retry(command: { readonly threadId: number; readonly actorEmail: string; readonly operationKey: string; readonly messageKey: string }): Promise<ITicketCommunicationSendResult> {
    if (!command.operationKey.trim()) {
      throw new TicketCommunicationError("TKT_COMM_DUPLICATE_OPERATION", "Thiếu khóa thao tác gửi lại email.");
    }
    const thread = await this.requireThread(command.threadId);
    const ticket = await this.requireTicket(thread.ticketId, command.actorEmail);
    if (!await this.authorization.can({ actorEmail: command.actorEmail, action: TICKET_COMMUNICATION_ACTION_CODES.retry, ticket })) {
      throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Bạn không có quyền gửi lại email.");
    }
    const message = await this.messages.getByMessageKey(command.messageKey);
    if (!message || message.threadId !== thread.id || message.direction !== "Outbound" || !message.bodyContentUrl) {
      throw new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", "Không tìm thấy email có thể gửi lại.");
    }
    if (message.deliveryStatus !== "Failed" && message.deliveryStatus !== "DeadLetter") {
      throw new TicketCommunicationError("TKT_COMM_DUPLICATE_OPERATION", "Chỉ email gửi thất bại mới được thử lại.");
    }
    const transported = await this.transport.send({
      contractVersion: "1.0", operation: "RetryOutbound", idempotencyKey: message.idempotencyKey,
      messageKey: message.messageKey, threadKey: thread.threadKey, audience: thread.audience,
      senderProfileId: thread.audience === "Vendor" ? thread.mailboxProfileId : undefined,
      correlationId: message.correlationId,
    });
    const deliveryStatus = transported.outcome === "Sent" ? "Sent" : transported.outcome === "Accepted" ? "Pending" : "Failed";
    const updated = await this.persistDelivery(message, { deliveryStatus, sentAt: deliveryStatus === "Sent" ? this.now() : undefined });
    const result = this.result(updated);
    return { ...result, warning: result.deliveryStatus === "Failed" ? "Gửi lại email chưa thành công." : undefined };
  }

  private async validateRecipients(
    thread: ITicketCommunicationThread,
    ticket: ITicketCommunicationTicketSnapshot,
    profile: IVendorCommunicationProfile | undefined,
    to: readonly string[],
    cc: readonly string[],
  ): Promise<{ to: readonly ICommunicationAddress[]; cc: readonly ICommunicationAddress[]; warnings: readonly string[] }> {
    const profileAddresses = profile ? [...profile.to, ...profile.cc].map((item) => item.address) : [];
    if (profile) {
      const allowed = new Set(profileAddresses.map((value) => value.toLowerCase()));
      if ([...to, ...cc].some((value) => !allowed.has(value.trim().toLowerCase()))) {
        throw new TicketCommunicationError("TKT_COMM_RECIPIENT_INVALID", "Người nhận Hãng phải thuộc profile đã duyệt.");
      }
    }
    const vendorAddresses = thread.audience === "Customer" && ticket.vendorId
      ? (await this.profiles.listActiveByVendorId(ticket.vendorId)).reduce<string[]>((all, item) => all.concat([...item.to, ...item.cc].map((address) => address.address)), [])
      : profileAddresses;
    return this.recipientPolicy.evaluate({
      audience: thread.audience,
      inputTo: to,
      inputCc: cc,
      requesterEmail: ticket.requesterEmail,
      customerDomains: ticket.customerDomains,
      vendorAddresses,
      source: profile ? "Profile" : "Manual",
    });
  }

  private async afterSend(thread: ITicketCommunicationThread, ticket: ITicketCommunicationTicketSnapshot, message: ITicketCommunicationMessage): Promise<void> {
    await this.threads.update({
      id: thread.id,
      expectedVersion: thread.version,
      status: "Active",
      lastMessageAt: message.occurredAt,
      lastOutboundAt: message.occurredAt,
    }).catch(() => undefined);
    await this.tickets.appendCommunicationActivity({
      ticketId: ticket.ticketId,
      actorEmail: message.actorEmail || "system",
      occurredAt: message.occurredAt,
      summary: this.activitySummary(thread, message),
      threadKey: thread.threadKey,
      messageKey: message.messageKey,
      idempotencyKey: `${message.idempotencyKey}:activity:outbound`,
    });
  }

  private activitySummary(thread: ITicketCommunicationThread, message: ITicketCommunicationMessage): string {
    const audience = thread.audience === "Customer" ? "khách hàng" : "hãng";
    if (message.deliveryStatus === "Sent") return `Đã gửi email ${audience}`;
    if (message.deliveryStatus === "Pending" || message.deliveryStatus === "Processing") return `Email ${audience} đang chờ gửi`;
    return `Gửi email ${audience} chưa thành công`;
  }

  private async requireThread(id: number): Promise<ITicketCommunicationThread> {
    const thread = await this.threads.getById(id);
    if (!thread) throw new TicketCommunicationError("TKT_COMM_THREAD_NOT_FOUND", "Không tìm thấy luồng trao đổi.");
    return thread;
  }

  private async requireTicket(id: number, actorEmail: string): Promise<ITicketCommunicationTicketSnapshot> {
    const ticket = await this.tickets.getTicket(id, actorEmail.trim().toLowerCase());
    if (!ticket) throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Không có quyền truy cập phiếu.");
    return ticket;
  }

  private async requireSendPermission(thread: ITicketCommunicationThread, ticket: ITicketCommunicationTicketSnapshot, actorEmail: string): Promise<void> {
    const action = thread.audience === "Customer" ? TICKET_COMMUNICATION_ACTION_CODES.customerSend : TICKET_COMMUNICATION_ACTION_CODES.vendorSend;
    if (!await this.authorization.can({ actorEmail: actorEmail.trim().toLowerCase(), action, ticket })) {
      throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Bạn không có quyền gửi email trong luồng này.");
    }
  }

  private async requireProfile(
    thread: ITicketCommunicationThread,
    ticket: ITicketCommunicationTicketSnapshot,
  ): Promise<IVendorCommunicationProfile> {
    if (thread.audience !== "Vendor") throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Luồng không có profile Hãng.");
    const profile = await this.profiles.getById(thread.mailboxProfileId);
    const resolution = profile ? this.profileResolution.resolve([profile], ticket, this.now()) : { state: "NotFound" as const };
    if (!profile || resolution.state !== "Resolved" || profile.vendorId !== thread.vendorId || profile.senderMailbox.trim().toLowerCase() !== thread.senderMailbox) {
      throw new TicketCommunicationError("TKT_COMM_PROFILE_NOT_FOUND", "Profile Hãng không còn hợp lệ.");
    }
    return profile;
  }

  private result(message: ITicketCommunicationMessage): ITicketCommunicationSendResult {
    const status = message.deliveryStatus === "Sent" ? "Sent" : message.deliveryStatus === "Failed" || message.deliveryStatus === "DeadLetter" ? "Failed" : "Pending";
    return { messageKey: message.messageKey, deliveryStatus: status };
  }

  private async failDelivery(
    thread: ITicketCommunicationThread,
    ticket: ITicketCommunicationTicketSnapshot,
    message: ITicketCommunicationMessage,
    warning: string,
    notificationLogId?: number,
  ): Promise<ITicketCommunicationSendResult> {
    const failed = await this.persistDelivery(message, { deliveryStatus: "Failed", notificationLogId });
    await this.afterSend(thread, ticket, failed).catch(() => undefined);
    const result = this.result(failed);
    return { ...result, warning: result.deliveryStatus === "Failed" ? warning : undefined };
  }

  private async persistDelivery(
    message: ITicketCommunicationMessage,
    patch: Omit<IUpdateCommunicationDeliveryRecord, "id" | "expectedVersion">,
  ): Promise<ITicketCommunicationMessage> {
    try {
      return await this.messages.updateDelivery({ id: message.id, expectedVersion: message.version, ...patch });
    } catch (caught) {
      if (!(caught instanceof TicketCommunicationError) || caught.code !== "TKT_COMM_CONCURRENCY_CONFLICT") throw caught;
      const reconciled = await this.messages.getByMessageKey(message.messageKey);
      if (!reconciled || reconciled.id !== message.id) throw caught;
      return reconciled;
    }
  }

  private preview(html: string): string {
    return this.sanitizeHtml(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 1000);
  }

  private sanitizeHtml(html: string): string {
    return String(html || "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "")
      .replace(/javascript\s*:/gi, "");
  }

  private concurrency(): never {
    throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Luồng trao đổi đã được cập nhật.");
  }

  private key(value: string): string {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
    return (hash >>> 0).toString(36).toUpperCase();
  }
}
