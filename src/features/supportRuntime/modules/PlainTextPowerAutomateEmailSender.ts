import type { IEmailNotificationPayload } from "@core/services";
import { isStandardEmailHtml } from "@features/supportCore/email/standardEmailRenderer";

interface IEmailSender {
  sendEmail(payload: IEmailNotificationPayload): Promise<boolean>;
}

/**
 * Converts the canonical plain-text email body into safe HTML for Outlook.
 * Email templates are authored as plain text, so HTML is escaped instead of
 * being interpreted as markup.
 */
export const plainTextEmailBodyToHtml = (body: string): string => body
  .replace(/\r\n/g, "\n")
  .replace(/\r/g, "\n")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;")
  .replace(/\n/g, "<br/>");

/** Composition adapter for plain-text FRM/TKT email bodies and standard HTML. */
export class PlainTextPowerAutomateEmailSender implements IEmailSender {
  public constructor(private readonly sender: IEmailSender) {}

  public sendEmail(payload: IEmailNotificationPayload): Promise<boolean> {
    const emailContent = isStandardEmailHtml(payload.emailContent)
      ? payload.emailContent
      : plainTextEmailBodyToHtml(payload.emailContent);

    return this.sender.sendEmail({
      ...payload,
      emailContent,
    });
  }
}

