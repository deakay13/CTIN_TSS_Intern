import type { IEmailNotificationPayload } from "@core/services";
import type { IHighlightedEmailNotificationPayload } from "@features/supportCore/email/standardEmailModel";
import { ENV_TEAMS_APP_ID_TSS, ENV_WEBPART_ID } from "@config/EnvConfig";
import { generateDeepLinkWithParams, generateTicketActionDeepLink } from "@core/helper/teamsDeepLinkHelper";
import {
  isStandardEmailHtml,
  renderStandardEmailHtml,
} from "@features/supportCore/email/standardEmailRenderer";

interface IEmailSender {
  sendEmail(payload: IEmailNotificationPayload): Promise<boolean>;
}

interface IPlainTextPowerAutomateEmailSenderOptions {
  readonly includeGreeting?: boolean;
  readonly includePortalCta?: boolean;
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
  public constructor(
    private readonly sender: IEmailSender,
    private readonly options: IPlainTextPowerAutomateEmailSenderOptions = {},
  ) {}

  public sendEmail(payload: IHighlightedEmailNotificationPayload): Promise<boolean> {
    const emailContent = isStandardEmailHtml(payload.emailContent)
      ? payload.emailContent
      : renderStandardEmailHtml({
        brandName: "CTIN - TSS",
        headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
        title: payload.subject,
        greeting: this.options.includeGreeting !== false && payload.receiver.name
          ? `Kính gửi ${payload.receiver.name},`
          : undefined,
        details: payload.ticketCode
          ? [{ label: "Mã phiếu", value: payload.ticketCode }]
          : undefined,
        contentText: payload.emailContent,
        contentHighlight: payload.contentHighlight,
        cta: this.options.includePortalCta === false ? undefined : {
          label: payload.portalAction === "waitApproval" ? "Mở yêu cầu phê duyệt" : payload.ticketId ? "Xem chi tiết phiếu" : "Mở cổng hỗ trợ TSS",
          url: payload.ticketId
            ? payload.portalAction === "waitApproval"
              ? generateTicketActionDeepLink(
                ENV_WEBPART_ID,
                ENV_TEAMS_APP_ID_TSS,
                payload.ticketId,
                "waitApproval",
                "Phê duyệt chuyển Ticket sang chờ",
              )
              : generateDeepLinkWithParams(
              ENV_WEBPART_ID,
              "ticketDetail",
              ENV_TEAMS_APP_ID_TSS,
              payload.ticketId,
              undefined,
              "Xem chi tiết phiếu",
              )
            : generateDeepLinkWithParams(
              ENV_WEBPART_ID,
              "tickets",
              ENV_TEAMS_APP_ID_TSS,
              undefined,
              undefined,
              "Mở cổng hỗ trợ TSS",
            ),
        },
      });

    return this.sender.sendEmail({
      ...payload,
      emailContent,
    });
  }
}

