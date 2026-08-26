import type { IEmailNotificationPayload } from "@core/services";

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

/** Composition adapter for plain-text FRM/TKT email bodies. */
export class PlainTextPowerAutomateEmailSender implements IEmailSender {
  public constructor(private readonly sender: IEmailSender) {}

  public sendEmail(payload: IEmailNotificationPayload): Promise<boolean> {
    return this.sender.sendEmail({
      ...payload,
      emailContent: plainTextEmailBodyToHtml(payload.emailContent),
    });
  }
}

