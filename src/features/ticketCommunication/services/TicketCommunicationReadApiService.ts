import type {
  ITicketCommunicationArchivePort,
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationMessageRepository,
  ITicketCommunicationThreadRepository,
  ITicketCommunicationTicketPort,
} from "../contracts/TicketCommunicationPorts";
import type {
  ITicketCommunicationEvidenceItem,
  ITicketCommunicationReadApi,
  TicketCommunicationThreadAccessResult,
} from "../contracts/TicketCommunicationReadApi";
import { TICKET_COMMUNICATION_ACTION_CODES } from "../contracts/TicketCommunicationContracts";

export class TicketCommunicationReadApiService implements ITicketCommunicationReadApi {
  public constructor(
    private readonly threads: ITicketCommunicationThreadRepository,
    private readonly messages: ITicketCommunicationMessageRepository,
    private readonly tickets: ITicketCommunicationTicketPort,
    private readonly authorization: ITicketCommunicationAuthorizationPort,
    private readonly archive: ITicketCommunicationArchivePort,
    private readonly openThreadUrl: (ticketId: number, threadKey: string) => string,
  ) {}

  public async getVendorThreadByRmaCaseId(input: { readonly rmaCaseId: number; readonly ticketId: number; readonly actorEmail: string }): Promise<TicketCommunicationThreadAccessResult> {
    try {
      const ticket = await this.tickets.getTicket(input.ticketId, input.actorEmail.trim().toLowerCase());
      if (!ticket || !await this.authorization.can({ actorEmail: input.actorEmail, action: TICKET_COMMUNICATION_ACTION_CODES.view, ticket })) {
        return { state: "Forbidden" };
      }
      const thread = await this.threads.getVendorByRmaCaseId(input.rmaCaseId, input.ticketId);
      if (!thread || thread.audience !== "Vendor" || thread.rmaCaseId !== input.rmaCaseId) return { state: "Available" };
      return {
        state: "Available",
        thread: {
          threadKey: thread.threadKey,
          ticketId: thread.ticketId,
          rmaCaseId: thread.rmaCaseId,
          vendorId: thread.vendorId,
          status: thread.status,
          lastMessageAt: thread.lastMessageAt,
          lastInboundAt: thread.lastInboundAt,
          lastOutboundAt: thread.lastOutboundAt,
          hasNewInbound: thread.hasNewInbound,
          openThreadUrl: this.openThreadUrl(thread.ticketId, thread.threadKey),
        },
      };
    } catch {
      return { state: "Unavailable" };
    }
  }

  public async listVendorEvidence(input: { readonly rmaCaseId: number; readonly ticketId: number; readonly actorEmail: string }): Promise<readonly ITicketCommunicationEvidenceItem[]> {
    const access = await this.getVendorThreadByRmaCaseId(input);
    if (access.state !== "Available" || !access.thread) return [];
    const ticket = await this.tickets.getTicket(input.ticketId, input.actorEmail.trim().toLowerCase());
    if (!ticket) return [];
    const thread = await this.threads.getVendorByRmaCaseId(input.rmaCaseId, input.ticketId);
    if (!thread) return [];
    const result: Array<{ threadKey: string; messageKey: string; attachmentKey?: string; label: string; occurredAt: string; url: string }> = [];
    let continuationToken: string | undefined;
    const visited = new Set<string>();
    do {
      const page = await this.messages.listByThreadId({ threadId: thread.id, pageSize: 100, continuationToken });
      for (const message of page.items) {
        const bodyUrl = message.bodyContentUrl
          ? await this.archive.resolveAuthorizedUrl({
              url: message.bodyContentUrl, actorEmail: input.actorEmail, ticketId: input.ticketId,
              ticketCode: ticket.ticketCode, threadKey: thread.threadKey, messageKey: message.messageKey,
            })
          : undefined;
        if (bodyUrl) result.push({ threadKey: thread.threadKey, messageKey: message.messageKey, label: message.subject, occurredAt: message.occurredAt, url: bodyUrl });
        for (const attachment of message.attachments) {
          const url = attachment.url
            ? await this.archive.resolveAuthorizedUrl({
                url: attachment.url, actorEmail: input.actorEmail, ticketId: input.ticketId,
                ticketCode: ticket.ticketCode, threadKey: thread.threadKey, messageKey: message.messageKey,
              })
            : undefined;
          if (url) result.push({ threadKey: thread.threadKey, messageKey: message.messageKey, attachmentKey: attachment.attachmentKey, label: attachment.fileName, occurredAt: message.occurredAt, url });
        }
      }
      if (page.continuationToken && visited.has(page.continuationToken)) throw new Error("Continuation token lịch sử email bị lặp.");
      if (page.continuationToken) visited.add(page.continuationToken);
      continuationToken = page.continuationToken;
    } while (continuationToken);
    return result;
  }
}
