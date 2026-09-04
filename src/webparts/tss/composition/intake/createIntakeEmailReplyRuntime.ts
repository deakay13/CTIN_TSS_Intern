import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import type { IIntakeEmailReplyRuntime } from "@features/intakeRequest";
import {
  IntakeEmailReplyService,
  IntakeLogRepository,
  IntakeRequestRepository,
} from "@features/intakeRequest";
import { IntakeCommandRepository } from
  "@features/intakeRequest/repositories/IntakeCommandRepository";
import { renderStandardEmailHtml } from "@features/supportCore/email/standardEmailRenderer";
import type { IFrmRuntime } from
  "@features/supportRuntime/modules/frmRuntimeTypes";
import { PlainTextPowerAutomateEmailSender } from
  "@features/supportRuntime/modules/PlainTextPowerAutomateEmailSender";

import { FrmIntakeEmailTemplateGateway } from
  "./FrmIntakeEmailTemplateGateway";
import { SharePointIntakeEmailContactResolver } from
  "./SharePointIntakeEmailContactResolver";

const unavailableRetry = (): void => undefined;

export const createIntakeEmailReplyRuntime = (
  context: WebPartContext,
  frm?: IFrmRuntime,
): IIntakeEmailReplyRuntime => {
  const retry = frm ? () => frm.retry() : unavailableRetry;
  if (!frm) {
    return {
      status: "error",
      error: "Chức năng mẫu email FRM chưa được cấu hình.",
      retry,
    };
  }
  if (frm.status === "loading") return { status: "loading", retry };
  if (frm.status === "error") {
    return {
      status: "error",
      error: frm.error || "Không thể kết nối chức năng mẫu email FRM.",
      retry,
    };
  }
  if (!frm.services) {
    return {
      status: "error",
      error: "Dịch vụ mẫu email FRM chưa sẵn sàng.",
      retry,
    };
  }

  const queryRepository = new IntakeRequestRepository(context);
  const commandRepository = new IntakeCommandRepository(queryRepository);
  const logRepository = new IntakeLogRepository(context);
  const emailService = new PlainTextPowerAutomateEmailSender(
    new PowerAutomateEmailService(context),
  );
  const service = new IntakeEmailReplyService(
    new FrmIntakeEmailTemplateGateway(
      frm.services.runtimeEmailService,
      new SharePointIntakeEmailContactResolver(context),
    ),
    {
      send: (payload) => {
        const formattedHtml = renderStandardEmailHtml({
          brandName: "CTIN - TSS",
          headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
          title: payload.subject,
          greeting: payload.recipientName ? `Kính gửi ${payload.recipientName},` : undefined,
          intro: "Chúng tôi xin gửi thông tin phản hồi liên quan đến yêu cầu hỗ trợ của Quý khách:",
          contentText: payload.body,
          cta: ENV_TSS_TARGET_SITE_URL ? {
            label: "Mở cổng hỗ trợ TSS",
            url: ENV_TSS_TARGET_SITE_URL,
          } : undefined,
        });

        return emailService.sendEmail({
          receiver: {
            email: payload.recipientEmail,
            name: payload.recipientName || payload.recipientEmail,
          },
          subject: payload.subject,
          emailContent: formattedHtml,
        });
      },
    },
    commandRepository,
    logRepository,
  );

  return { status: "ready", service, retry };
};
