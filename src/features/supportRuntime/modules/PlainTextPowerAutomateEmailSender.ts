import type { IEmailNotificationPayload } from "@core/services";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import {
  isStandardEmailHtml,
  renderStandardEmailHtml,
} from "@features/supportCore/email/standardEmailRenderer";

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

/**
 * Composition adapter for FRM/TKT email bodies.
 *
 * FRM owns the subject and message content; this shared sender owns the
 * standard HTML envelope so individual business adapters do not duplicate it.
 */
export class PlainTextPowerAutomateEmailSender implements IEmailSender {
  public constructor(private readonly sender: IEmailSender) {}

  public sendEmail(payload: IEmailNotificationPayload): Promise<boolean> {
    const emailContent = isStandardEmailHtml(payload.emailContent)
      ? payload.emailContent
      : renderStandardEmailHtml({
        brandName: "CTIN - TSS",
        headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
        title: payload.subject,
        greeting: payload.receiver.name
          ? `Kính gửi ${payload.receiver.name},`
          : undefined,
        details: payload.ticketCode
          ? [{ label: "Mã phiếu", value: payload.ticketCode }]
          : undefined,
        contentText: payload.emailContent,
        cta: ENV_TSS_TARGET_SITE_URL ? {
          label: payload.ticketId ? "Xem chi tiết phiếu" : "Mở cổng hỗ trợ TSS",
          url: payload.ticketId
            ? `${ENV_TSS_TARGET_SITE_URL}?ticketId=${payload.ticketId}`
            : ENV_TSS_TARGET_SITE_URL,
        } : undefined,
      });

    return this.sender.sendEmail({
      ...payload,
      emailContent,
    });
  }
}

