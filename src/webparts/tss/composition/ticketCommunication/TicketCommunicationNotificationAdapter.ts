import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { ITicketCommunicationNotificationPort } from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import { SharePointCommunicationRepositoryBase } from "@features/ticketCommunication/repositories/SharePointCommunicationRepositoryBase";

export class TicketCommunicationNotificationAdapter extends SharePointCommunicationRepositoryBase implements ITicketCommunicationNotificationPort {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async enqueueOutbound(input: Parameters<ITicketCommunicationNotificationPort["enqueueOutbound"]>[0]): Promise<{ readonly id: number; readonly created: boolean }> {
    const title = this.listTitle();
    const existingId = await this.findExistingId(title, input.messageKey);
    if (existingId) return { id: existingId, created: false };
    const payload = {
      Title: `Communication-${input.messageKey}`,
      TicketIdId: input.ticketId,
      EntityKey: input.messageKey,
      IdempotencyKey: input.messageKey,
      SourceModule: "TKT",
      Channel: "Email",
      ActionType: "SendEmailReply",
      Status: "Pending",
      RetryCount: 0,
      MaxRetries: 3,
      RecipientsJson: JSON.stringify({
        from: input.senderMailbox,
        profileId: input.profileId,
        to: input.to,
        cc: input.cc,
        correlationId: input.correlationId,
      }),
    };
    try {
      const id = await this.addWithoutRetry(title, payload);
      if (id) return { id, created: true };
    } catch (error) {
      const reconciledId = await this.findExistingId(title, input.messageKey);
      if (reconciledId) return { id: reconciledId, created: false };
      throw error;
    }
    const reconciledId = await this.findExistingId(title, input.messageKey);
    if (!reconciledId) throw new Error("Communication NotificationLog không trả về ID.");
    return { id: reconciledId, created: false };
  }

  private async findExistingId(title: string, messageKey: string): Promise<number | undefined> {
    const existing = await this.getItems<Record<string, unknown>>(title, {
      select: ["Id"], filter: `IdempotencyKey eq '${this.escape(messageKey)}'`, top: 2,
    });
    if (existing.items.length > 1) throw new Error("Phát hiện trùng Communication NotificationLog.");
    const id = Number(existing.items[0]?.Id);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private listTitle(): string {
    if (!ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE) throw new Error("Chưa cấu hình NotificationLog.");
    return ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE;
  }
}
