import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_POWER_AUTOMATE_FLOW_URL,
  ENV_DISABLE_NOTIFICATIONS,
} from "@config/EnvConfig";
import { createLogger } from "@core/helper";

const logger = createLogger("PowerAutomateEmailService");

export interface IEmailNotificationPayload {
  receiver: {
    email: string;
    name: string;
  };
  cc?: Array<{
    email: string;
    name: string;
  }>;
  sender?: {
    email: string;
    name: string;
  };
  subject: string;
  emailContent: string;
  /** Durable delivery identity used by Power Automate to deduplicate retries. */
  idempotencyKey?: string;
  notificationLogId?: number;
  ticketId?: number;
  ticketCode?: string;
  action?: string;
  target?: string;
  channel?: string;
  attachments?: Array<{
    fileName: string;
    fileContent: string;
  }>;
}

/**
 * Core service cho phép gửi email thông báo qua Power Automate Webhook.
 * Đã chuẩn hóa theo tài liệu .docs/API Email Powerautomate.txt
 */
export class PowerAutomateEmailService {
  private context?: WebPartContext;

  constructor(context?: WebPartContext) {
    this.context = context;
  }

  /**
   * Send email notification via Power Automate Webhook configured in .env
   */
  public static async sendDirectEmail(
    payload: IEmailNotificationPayload,
  ): Promise<boolean> {
    if (ENV_DISABLE_NOTIFICATIONS) {
      logger.log("Notifications disabled — skipping email");
      return true;
    }

    if (!ENV_POWER_AUTOMATE_FLOW_URL) {
      logger.warn("ENV_POWER_AUTOMATE_FLOW_URL not configured in .env — skipping email");
      return false;
    }

    // Chuẩn hóa danh sách nhiều email nếu được phân tách bằng dấu phẩy (,) hoặc chấm phẩy (;)
    const sanitizedEmail = payload.receiver.email
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter(Boolean)
      .join("; ");

    const formattedPayload: IEmailNotificationPayload = {
      ...payload,
      receiver: {
        ...payload.receiver,
        email: sanitizedEmail,
      },
    };

    logger.log("Sending direct email via Power Automate Webhook", {
      To: `${formattedPayload.receiver.name} <${formattedPayload.receiver.email}>`,
      Subject: formattedPayload.subject,
    });

    try {
      const response = await fetch(ENV_POWER_AUTOMATE_FLOW_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formattedPayload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error(`HTTP ${response.status}: ${errorText}`);
        return false;
      }

      logger.log("Email sent successfully");
      return true;
    } catch (error) {
      logger.error("Exception sending email:", error);
      return false;
    }
  }

  public async sendEmail(
    payload: IEmailNotificationPayload,
  ): Promise<boolean> {
    return PowerAutomateEmailService.sendDirectEmail(payload);
  }

  /**
   * Build claims string from email (for SharePoint user identification)
   */
  public static buildClaims(email: string, existingClaims?: string): string {
    return existingClaims ?? `i:0#.f|membership|${email.toLowerCase()}`;
  }
}

export default PowerAutomateEmailService;
