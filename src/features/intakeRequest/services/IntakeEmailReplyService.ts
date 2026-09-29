import type {
  IIntakeEmailReplyContext,
  IIntakeEmailReplySendInput,
  IIntakeEmailReplyService,
  IIntakeEmailSender,
  IIntakeEmailTemplateChoiceSet,
  IIntakeEmailTemplateGateway,
  IntakeEmailReplySendResult,
} from "../contracts/IIntakeEmailReply";
import type {
  IIntakeCommandRepository,
  IIntakeLogRepository,
} from "../models/IIntakeRepositories";
import type { INotificationLog } from "../models/IIntakeRequest";
import {
  isValidIntakeEmailAddress,
  resolveIntakeEmailReplyRecipients,
  splitIntakeEmailRecipients,
} from "../email/policies/IntakeEmailReplyRecipientPolicy";

const isValidRecipientList = (value: string): boolean => {
  const addresses = splitIntakeEmailRecipients(value);
  return addresses.length > 0 && addresses.every(isValidIntakeEmailAddress);
};

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export default class IntakeEmailReplyService implements IIntakeEmailReplyService {
  public constructor(
    private readonly templates: IIntakeEmailTemplateGateway,
    private readonly sender: IIntakeEmailSender,
    private readonly commands: IIntakeCommandRepository,
    private readonly logs: IIntakeLogRepository,
  ) {}

  public prepare(
    context: IIntakeEmailReplyContext,
    signal?: AbortSignal,
  ): Promise<IIntakeEmailTemplateChoiceSet> {
    return this.templates.prepare(context, signal);
  }

  public async send(
    input: IIntakeEmailReplySendInput,
  ): Promise<IntakeEmailReplySendResult> {
    const recipients = resolveIntakeEmailReplyRecipients(
      input.recipientEmail,
      input.context.sourceToRecipients,
      input.context.sourceCcRecipients,
      input.additionalCcRecipients,
    );
    this.validate(input);
    if (!recipients.cc.every(isValidIntakeEmailAddress)) {
      throw new Error("Danh sách CC không hợp lệ. Vui lòng kiểm tra lại.");
    }
    const normalizedInput = { ...input, recipientEmail: recipients.to.join(";") };

    try {
      const sent = await this.sender.send({
        recipientEmail: normalizedInput.recipientEmail,
        recipientName: input.recipientName.trim() || input.recipientEmail.trim(),
        ccRecipients: recipients.cc,
        subject: input.subject.trim(),
        body: input.body,
      });
      if (!sent) throw new Error("Dịch vụ gửi email không xác nhận thành công.");
    } catch (error) {
      const detail = errorMessage(error);
      await this.safeLog(this.logPayload(normalizedInput, recipients.cc, "Failed", detail));
      throw new Error(`Không thể gửi email phản hồi. ${detail}`);
    }

    let trackingError: string | undefined;
    if (input.context.intakeId !== undefined) {
      try {
        await this.commands.updateIntake(input.context.intakeId, { IsReply: true });
      } catch (error) {
        trackingError = errorMessage(error);
      }
    }

    await this.safeLog(this.logPayload(normalizedInput, recipients.cc, "Success", trackingError));

    if (trackingError) {
      return {
        status: "sent_with_tracking_error",
        warning: "Email đã được gửi nhưng chưa thể cập nhật trạng thái phản hồi. Vui lòng làm mới hoặc liên hệ quản trị viên; không gửi lại để tránh trùng email.",
      };
    }

    return { status: "sent" };
  }

  private validate(input: IIntakeEmailReplySendInput): void {
    const findings: string[] = [];
    if (!isValidRecipientList(input.recipientEmail)) {
      findings.push("Địa chỉ email người nhận không hợp lệ.");
    }
    if (!input.selectedTemplateKey.trim()) findings.push("Chưa chọn mẫu email.");
    if (!input.subject.trim()) findings.push("Tiêu đề email đang để trống.");
    if (!input.body.trim()) findings.push("Nội dung email đang để trống.");
    if (findings.length) {
      throw new Error(`Vui lòng kiểm tra thông tin email. ${findings.join(" ")}`);
    }
  }

  private logPayload(
    input: IIntakeEmailReplySendInput,
    ccRecipients: readonly string[],
    status: "Success" | "Failed",
    lastError?: string,
  ): Partial<INotificationLog> {
    const entityId = input.context.intakeId
      ?? input.context.ticketId
      ?? input.context.referenceCode;
    return {
      channel: "Email",
      status,
      intakeId: input.context.intakeId,
      ticketId: input.context.ticketId,
      sourceModule: "Intake",
      actionType: "SendEmailReply",
      recipientsJson: JSON.stringify({
        to: input.recipientEmail.trim(),
        cc: ccRecipients,
        subject: input.subject.trim(),
        templateKey: input.selectedTemplateKey,
      }),
      idempotencyKey: `Intake-EmailReply-${entityId}-${Date.now()}`,
      entityKey: `IntakeReply-${entityId}`,
      lastError,
    };
  }

  private async safeLog(payload: Partial<INotificationLog>): Promise<void> {
    try {
      await this.logs.addNotificationLog(payload);
    } catch {
      // Email outcome remains authoritative when audit logging is unavailable.
    }
  }
}
