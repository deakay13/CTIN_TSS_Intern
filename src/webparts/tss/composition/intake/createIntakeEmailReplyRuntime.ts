import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import type { IIntakeEmailReplyRuntime } from "@features/intakeRequest";
import {
  IntakeEmailReplyService,
  IntakeLogRepository,
  IntakeRequestRepository,
} from "@features/intakeRequest";
import { IntakeCommandRepository } from
  "@features/intakeRequest/repositories/IntakeCommandRepository";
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
      send: (payload) => emailService.sendEmail({
        receiver: {
          email: payload.recipientEmail,
          name: payload.recipientName || payload.recipientEmail,
        },
        subject: payload.subject,
        emailContent: payload.body,
      }),
    },
    commandRepository,
    logRepository,
  );

  return { status: "ready", service, retry };
};
