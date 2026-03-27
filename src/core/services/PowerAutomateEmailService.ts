import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { AadTokenProvider } from "@microsoft/sp-http";
import {
  ENV_POWER_AUTOMATE_FLOW_URL,
  ENV_DISABLE_NOTIFICATIONS,
} from "@config/EnvConfig";
import { createLogger } from "@core/helper";

const logger = createLogger("PowerAutomateEmailService");

const POWER_AUTOMATE_RESOURCE = "https://service.flow.microsoft.com/";

export interface IEmailNotificationPayload {
  receiver: {
    email: string;
    name: string;
  };
  cc?: {
    email: string;
    name: string;
  }[];
  sender?: {
    email: string;
    name: string;
  };
  subject: string;
  emailContent: string;
  attachments?: {
    fileName: string;
    fileContent: string;
  }[];
}

export class PowerAutomateEmailService {
  private context: WebPartContext;

  constructor(context: WebPartContext) {
    this.context = context;
  }

  public async sendEmail(
    payload: IEmailNotificationPayload,
  ): Promise<boolean> {
    if (ENV_DISABLE_NOTIFICATIONS) {
      logger.log("Notifications disabled — skipping email");
      return true;
    }

    if (!ENV_POWER_AUTOMATE_FLOW_URL) {
      logger.warn("ENV_POWER_AUTOMATE_FLOW_URL not configured — skipping");
      return false;
    }

    logger.log("Sending email", {
      To: `${payload.receiver.name} <${payload.receiver.email}>`,
      CC: payload.cc?.map((c) => `${c.name} <${c.email}>`) || [],
      Subject: payload.subject,
    });

    try {
      if (!this.context.aadTokenProviderFactory) {
        logger.error("aadTokenProviderFactory not available");
        return false;
      }

      const tokenProvider: AadTokenProvider =
        await this.context.aadTokenProviderFactory.getTokenProvider();
      const token = await tokenProvider.getToken(POWER_AUTOMATE_RESOURCE);

      const response = await fetch(ENV_POWER_AUTOMATE_FLOW_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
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
}

export default PowerAutomateEmailService;
