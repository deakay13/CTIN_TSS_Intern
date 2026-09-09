import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { Buffer } from "buffer";

import type { IEmailNotificationPayload } from "@core/services";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import type {
  ITicketCommunicationArchivePort,
  ITicketCommunicationCommandTransport,
  ITicketCommunicationMessageRepository,
  ITicketCommunicationTicketPort,
} from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import type {
  ICommunicationAttachmentReference,
  ITicketCommunicationCommandEnvelope,
  ITicketCommunicationMessage,
  ITicketCommunicationTicketSnapshot,
  ITicketCommunicationTransportResult,
} from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { TicketCommunicationError } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { CommunicationArtifactPolicy } from "@features/ticketCommunication/policies/CommunicationArtifactPolicy";

interface IEmailSender {
  sendEmail(payload: IEmailNotificationPayload): Promise<boolean>;
}

export interface ITicketCommunicationEmailConfigStatus {
  readonly valid: boolean;
  readonly reason?: string;
}

export const validateTicketCommunicationEmailConfig = (endpoint: string): ITicketCommunicationEmailConfigStatus => {
  const value = String(endpoint || "").trim();
  if (!value) {
    return { valid: false, reason: "Chức năng gửi email chưa được cấu hình. Vui lòng liên hệ quản trị viên." };
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) {
      return { valid: false, reason: "Cấu hình kết nối email không hợp lệ. Vui lòng liên hệ quản trị viên." };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: "Cấu hình kết nối email bị lỗi. Vui lòng liên hệ quản trị viên." };
  }
};

/**
 * Adapts stored Ticket Communication messages to the shared Power Automate
 * email payload. The archived body is the source of truth for sends and retries.
 */
export class PowerAutomateTicketCommunicationTransport implements ITicketCommunicationCommandTransport {
  private readonly artifactPolicy = new CommunicationArtifactPolicy();

  public constructor(
    private readonly context: WebPartContext,
    private readonly messages: Pick<ITicketCommunicationMessageRepository, "getByMessageKey">,
    private readonly tickets: Pick<ITicketCommunicationTicketPort, "getTicket">,
    private readonly archive: Pick<ITicketCommunicationArchivePort, "resolveAuthorizedUrl">,
    private readonly sender: IEmailSender,
    private readonly targetSiteUrl: string,
    private readonly archiveLibraryTitle: string,
  ) {}

  public async send(command: ITicketCommunicationCommandEnvelope): Promise<ITicketCommunicationTransportResult> {
    if (command.operation === "ReconcileOutbound") {
      return this.result(command, "NeedsReview");
    }

    const message = await this.requireMessage(command);
    const actorEmail = String(message.actorEmail || "").trim().toLowerCase();
    if (!actorEmail) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Không xác định được người thực hiện gửi email.");
    }
    const ticket = await this.tickets.getTicket(message.ticketId, actorEmail);
    if (!ticket || ticket.ticketId !== message.ticketId) {
      throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Không có quyền truy cập phiếu để gửi email.");
    }
    if (!message.bodyContentUrl) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Không tìm thấy nội dung email đã lưu trữ.");
    }

    const bodyUrl = await this.requireArchiveUrl(message.bodyContentUrl, "body", message, ticket, actorEmail);
    const emailContent = await this.readText(bodyUrl);
    const attachments = await this.loadAttachments(message, ticket, actorEmail);
    const sent = await this.sender.sendEmail({
      receiver: {
        email: message.to.map((item) => item.address).join("; "),
        name: message.to.map((item) => item.displayName).filter(Boolean).join(", "),
      },
      cc: message.cc.map((item) => ({ email: item.address, name: item.displayName || "" })),
      sender: { email: message.fromAddress, name: message.fromAddress },
      subject: message.subject,
      emailContent,
      idempotencyKey: message.idempotencyKey,
      notificationLogId: message.notificationLogId,
      ticketId: message.ticketId,
      ticketCode: ticket.ticketCode,
      action: command.operation,
      target: command.audience,
      channel: "Email",
      attachments,
    });

    return this.result(command, sent ? "Sent" : "Failed");
  }

  private async requireMessage(command: ITicketCommunicationCommandEnvelope): Promise<ITicketCommunicationMessage> {
    const message = await this.messages.getByMessageKey(command.messageKey);
    if (!message || message.direction !== "Outbound"
      || message.messageKey !== command.messageKey
      || message.threadKey !== command.threadKey
      || message.idempotencyKey !== command.idempotencyKey
      || message.correlationId !== command.correlationId) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Không tìm thấy email đã lưu trữ phù hợp với lệnh gửi.");
    }
    return message;
  }

  private async loadAttachments(
    message: ITicketCommunicationMessage,
    ticket: ITicketCommunicationTicketSnapshot,
    actorEmail: string,
  ): Promise<Array<{ readonly fileName: string; readonly fileContent: string }>> {
    const succeeded = message.attachments.filter((item) => item.archiveStatus === "Succeeded");
    return Promise.all(succeeded.map(async (attachment) => {
      if (!attachment.url) {
        throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Không tìm thấy tệp đính kèm đã lưu trữ.");
      }
      const url = await this.requireArchiveUrl(attachment.url, "attachment", message, ticket, actorEmail);
      return {
        fileName: attachment.fileName,
        fileContent: Buffer.from(new Uint8Array(await this.readBytes(url))).toString("base64"),
      };
    }));
  }

  private async requireArchiveUrl(
    value: string,
    kind: "body" | "attachment",
    message: ITicketCommunicationMessage,
    ticket: ITicketCommunicationTicketSnapshot,
    actorEmail: string,
  ): Promise<string> {
    const resolved = await this.archive.resolveAuthorizedUrl({
      url: value,
      actorEmail,
      ticketId: message.ticketId,
      ticketCode: ticket.ticketCode,
      threadKey: message.threadKey,
      messageKey: message.messageKey,
    });
    if (!resolved) return this.archiveError();

    try {
      const site = new URL(this.targetSiteUrl);
      const candidate = new URL(resolved, site.origin);
      const sitePath = site.pathname.replace(/\/$/, "");
      const library = this.artifactPolicy.sanitizeFileName(this.archiveLibraryTitle);
      const root = `${sitePath}/${library}/${this.artifactPolicy.buildMessagePath(ticket.ticketCode, message.threadKey, message.messageKey)}/`;
      const validPath = kind === "body"
        ? candidate.pathname === `${root}body.html`
        : candidate.pathname.startsWith(`${root}attachments/`);
      if (candidate.protocol !== "https:" || candidate.origin !== site.origin
        || candidate.username || candidate.password || candidate.search || candidate.hash || !validPath) {
        return this.archiveError();
      }
      return candidate.toString();
    } catch {
      return this.archiveError();
    }
  }

  private async readText(url: string): Promise<string> {
    const response = await fetchWithRetryAndTimeout(this.context.spHttpClient, url, "GET", {
      headers: { Accept: "text/html" },
    }, { maxRetries: 1, timeoutMs: 15000 });
    if (!response.ok) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Không thể đọc nội dung email đã lưu trữ.");
    }
    return response.text();
  }

  private async readBytes(url: string): Promise<ArrayBuffer> {
    const response = await fetchWithRetryAndTimeout(this.context.spHttpClient, url, "GET", {
      headers: { Accept: "application/octet-stream" },
    }, { maxRetries: 1, timeoutMs: 15000 });
    if (!response.ok) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Không thể đọc tệp đính kèm đã lưu trữ.");
    }
    return response.arrayBuffer();
  }

  private archiveError(): never {
    throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Đường dẫn nội dung email đã lưu trữ không hợp lệ.");
  }

  private result(
    command: ITicketCommunicationCommandEnvelope,
    outcome: "Sent" | "Failed" | "NeedsReview",
  ): ITicketCommunicationTransportResult {
    return {
      contractVersion: "1.0",
      idempotencyKey: command.idempotencyKey,
      outcome,
      messageKey: command.messageKey,
      deliveryStatus: outcome === "Sent" ? "Sent" : outcome === "Failed" ? "Failed" : undefined,
      correlationId: command.correlationId,
    };
  }
}
