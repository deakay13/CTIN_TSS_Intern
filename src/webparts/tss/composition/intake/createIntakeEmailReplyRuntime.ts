import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_CUSTOMER_COMM_MAILBOX } from "@config/EnvConfig";
import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import type { IIntakeEmailReplyRuntime } from "@features/intakeRequest";
import {
  type IIntakeEmailReplyContext,
  IntakeEmailReplyService,
  IntakeLogRepository,
  IntakeRequestRepository,
} from "@features/intakeRequest";
import { IntakeCommandRepository } from
  "@features/intakeRequest/repositories/IntakeCommandRepository";
import SharePointTicketStore from
  "@features/tickets/adapters/sharepointAdapter/SharePointTicketStore";
import type { IFrmRuntime } from
  "@features/supportRuntime/modules/frmRuntimeTypes";
import { PlainTextPowerAutomateEmailSender } from
  "@features/supportRuntime/modules/PlainTextPowerAutomateEmailSender";

import { FrmIntakeEmailTemplateGateway } from
  "./FrmIntakeEmailTemplateGateway";
import { SharePointIntakeEmailContactResolver } from
  "./SharePointIntakeEmailContactResolver";

const unavailableRetry = (): void => undefined;
const ASSIGNEE_LOOKUP_ERROR_MESSAGE =
  "Không thể tải thông tin kỹ sư xử lý cho phiếu liên quan. Vui lòng thử lại sau.";
const ABORT_ERROR_MESSAGE = "The operation was aborted.";

const createAbortError = (): Error => {
  const error = new Error(ABORT_ERROR_MESSAGE);
  error.name = "AbortError";
  return error;
};

const resolveAssigneeContext = async (
  context: IIntakeEmailReplyContext,
  ticketStore: SharePointTicketStore,
  signal?: AbortSignal,
): Promise<IIntakeEmailReplyContext> => {
  const explicitAssignee = context.assigneeEmail?.trim();
  if (explicitAssignee) return context;
  if (context.ticketId == null) return context;
  if (signal?.aborted) {
    throw createAbortError();
  }

  let ticket: Awaited<ReturnType<SharePointTicketStore["getById"]>>;
  try {
    ticket = await ticketStore.getById(context.ticketId);
  } catch {
    if (signal?.aborted) throw createAbortError();
    throw new Error(ASSIGNEE_LOOKUP_ERROR_MESSAGE);
  }
  if (!ticket?.primaryAssigneeId?.trim()) return context;
  return {
    ...context,
    assigneeEmail: ticket.primaryAssigneeId,
    assigneeName: context.assigneeName ?? ticket.primaryAssigneeName,
  };
};

const resolveSourceRecipientContext = async (
  replyContext: IIntakeEmailReplyContext,
  queryRepository: IntakeRequestRepository,
  signal?: AbortSignal,
): Promise<IIntakeEmailReplyContext> => {
  if (
    (replyContext.sourceToRecipients !== undefined
      && replyContext.sourceCcRecipients !== undefined)
    || replyContext.intakeId === undefined
  ) {
    return replyContext;
  }
  if (signal?.aborted) throw createAbortError();

  const intake = await queryRepository.getIntakeById(replyContext.intakeId);
  if (signal?.aborted) throw createAbortError();
  if (!intake) {
    throw new Error("Không thể tải email tiếp nhận gốc để lấy danh sách To/Cc.");
  }
  return {
    ...replyContext,
    sourceToRecipients: replyContext.sourceToRecipients ?? intake.emailToRecipients,
    sourceCcRecipients: replyContext.sourceCcRecipients ?? intake.emailCcRecipients,
  };
};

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
  const ticketStore = new SharePointTicketStore(context);
  const emailService = new PlainTextPowerAutomateEmailSender(
    new PowerAutomateEmailService(context),
    { includeGreeting: false, includePortalCta: false },
  );
  const gateway = new FrmIntakeEmailTemplateGateway(
    frm.services.runtimeEmailService,
    new SharePointIntakeEmailContactResolver(context),
  );
  const service = new IntakeEmailReplyService(
    {
      prepare: async (replyContext, signal) => {
        const contextWithSourceRecipients = await resolveSourceRecipientContext(
          replyContext, queryRepository, signal,
        );
        const resolvedContext = await resolveAssigneeContext(
          contextWithSourceRecipients,
          ticketStore,
          signal,
        );
        const choices = await gateway.prepare(resolvedContext, signal);
        return {
          ...choices,
          sourceToRecipients: resolvedContext.sourceToRecipients,
          sourceCcRecipients: resolvedContext.sourceCcRecipients,
        };
      },
    },
    {
      send: (payload) => emailService.sendEmail({
        receiver: {
          email: payload.recipientEmail,
          name: payload.recipientName || payload.recipientEmail,
        },
        subject: payload.subject,
        cc: payload.ccRecipients.map((email) => ({ email, name: email })),
        sender: {
          email: ENV_TSS_CUSTOMER_COMM_MAILBOX,
          name: "CTIN TSS",
        },
        idempotencyKey: payload.idempotencyKey,
        emailContent: payload.body,
      }),
    },
    commandRepository,
    logRepository,
    ENV_TSS_CUSTOMER_COMM_MAILBOX,
  );

  return { status: "ready", service, retry };
};
