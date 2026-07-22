import type { IEmailNotificationPayload } from "@core/services";

import type { ITicketNotificationIntent } from "../templates/ticketEmailTemplates";

export interface ITicketNotificationTransport {
  sendEmail(payload: IEmailNotificationPayload): Promise<boolean>;
}

export interface INotificationDispatchResult {
  sent: number;
  suppressed: number;
  failed: number;
}

export default class TicketNotificationService {
  private readonly sentIntentIds = new Set<string>();

  public constructor(private readonly transport: ITicketNotificationTransport) {}

  public async dispatch(
    intents: readonly ITicketNotificationIntent[],
  ): Promise<INotificationDispatchResult> {
    const result: INotificationDispatchResult = { sent: 0, suppressed: 0, failed: 0 };

    for (const intent of intents) {
      if (this.sentIntentIds.has(intent.id)) {
        result.suppressed += 1;
        continue;
      }

      const wasSent = await this.transport.sendEmail({
        receiver: {
          email: intent.recipient.email,
          name: intent.recipient.displayName,
        },
        subject: intent.subject,
        emailContent: intent.content,
      });
      if (!wasSent) {
        result.failed += 1;
        continue;
      }

      this.sentIntentIds.add(intent.id);
      result.sent += 1;
    }

    return result;
  }
}
