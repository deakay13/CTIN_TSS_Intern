import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";
import SharePointEmailTemplateRepository from "@features/dynamicForms/repositories/SharePointEmailTemplateRepository";
import { renderEmailVariables } from "@features/dynamicForms/services/policies/emailVariablePolicy";
import IntakeLogRepository from "../../repositories/IntakeLogRepository";

export interface IIntakeEmailReplyModalProps {
  isOpen: boolean;
  onClose(): void;
  intakeId?: number;
  ticketId?: number;
  ticketCode?: string;
  customerEmail?: string;
  customerName?: string;
  context?: WebPartContext;
  onSuccess?(): void;
}

export const IntakeEmailReplyModal: React.FC<IIntakeEmailReplyModalProps> = ({
  isOpen, onClose, intakeId, ticketId, ticketCode, customerEmail, customerName, context, onSuccess,
}) => {
  const [templates, setTemplates] = React.useState<IEmailTemplate[]>([]);
  const [isFetchingTemplates, setIsFetchingTemplates] = React.useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<number>();
  const [receiverEmail, setReceiverEmail] = React.useState("");
  const [receiverName, setReceiverName] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();
  const [successMsg, setSuccessMsg] = React.useState<string>();

  React.useEffect(() => {
    if (isOpen) {
      setReceiverEmail(customerEmail || "");
      setReceiverName(customerName || "");
      setSelectedTemplateId(undefined);
      setSubject("");
      setBody("");
      setErrorMsg(undefined);
      setSuccessMsg(undefined);

      if (context) {
        setIsFetchingTemplates(true);
        const repo = new SharePointEmailTemplateRepository(context);
        repo.list()
          .then((data: readonly IEmailTemplate[]) => setTemplates(Array.from(data || [])))
          .catch(() => setErrorMsg("Lỗi khi tải danh sách mẫu email."))
          .finally(() => setIsFetchingTemplates(false));
      }
    }
  }, [isOpen, customerEmail, customerName, context]);

  const templateOptions = React.useMemo(() => {
    return templates.map((t) => ({
      value: String(t.id),
      label: t.name || `Mẫu chưa có tên (ID: ${t.id})`,
    }));
  }, [templates]);

  const handleTemplateChange = (idStr: string | undefined) => {
    const id = idStr ? parseInt(idStr, 10) : undefined;
    setSelectedTemplateId(id);
    if (!id) {
      setSubject(""); setBody(""); return;
    }

    const template = templates.find((t) => t.id === id);
    if (!template) return;

    setErrorMsg(undefined);
    try {
      const refCode = ticketCode || (intakeId ? `INT-${intakeId}` : (ticketId ? `TK-${ticketId}` : ""));
      const variables = {
        TicketNumber: refCode,
        RequesterName: receiverName || "Khách hàng",
        RequesterEmail: receiverEmail,
      };
      const renderedSubject = renderEmailVariables(template.subject, variables);
      const renderedBody = renderEmailVariables(template.body, variables);
      setSubject(renderedSubject.value);
      setBody(renderedBody.value);
    } catch {
      setErrorMsg("Lỗi khi kết xuất mẫu email.");
      setSubject(""); setBody("");
    }
  };

  const handleSend = async () => {
    if (!selectedTemplateId || !receiverEmail || !subject || !body) {
      setErrorMsg("Vui lòng điền đầy đủ thông tin email.");
      return;
    }
    setIsSending(true);
    setErrorMsg(undefined);
    try {
      const emailService = new PowerAutomateEmailService();
      await emailService.sendEmail({
        receiver: { email: receiverEmail, name: receiverName || receiverEmail },
        subject,
        emailContent: body,
      });

      if (context) {
        try {
          const logRepo = new IntakeLogRepository(context);
          await logRepo.addNotificationLog({
            channel: "Email",
            status: "Success",
            intakeId: intakeId,
            ticketId: ticketId,
            sourceModule: "Intake",
            actionType: "SendEmailReply",
            recipientsJson: JSON.stringify({ to: receiverEmail, subject }),
            idempotencyKey: `Intake-EmailReply-${intakeId || ticketId || Date.now()}`,
            entityKey: `Intake-${intakeId || ticketId || "Reply"}`,
          });
        } catch (logErr) {
          console.error("[IntakeEmailReplyModal] Error recording log:", logErr);
        }
      }

      setSuccessMsg("Gửi Email phản hồi thành công!");
      if (onSuccess) onSuccess();
      setTimeout(() => { onClose(); }, 1200);
    } catch (err: any) {
      const errText = err?.message || String(err) || "Gửi email thất bại.";
      setErrorMsg(errText);
      if (context) {
        try {
          const logRepo = new IntakeLogRepository(context);
          await logRepo.addNotificationLog({
            channel: "Email",
            status: "Failed",
            intakeId: intakeId,
            ticketId: ticketId,
            sourceModule: "Intake",
            actionType: "SendEmailReply",
            lastError: errText,
            recipientsJson: JSON.stringify({ to: receiverEmail, subject }),
            idempotencyKey: `Intake-EmailReply-Failed-${intakeId || ticketId || Date.now()}`,
            entityKey: `Intake-${intakeId || ticketId || "Reply"}`,
          });
        } catch (logErr) {
          console.error("[IntakeEmailReplyModal] Error recording failed log:", logErr);
        }
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleCancel = async () => {
    if (intakeId) {
      try {
        const { IntakeCommandRepository } = await import("../../repositories/IntakeCommandRepository");
        const repo = new IntakeCommandRepository(undefined as any);
        await repo.updateIntake(intakeId, { IsReply: false });
      } catch (e) { console.error(e); }
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => void handleCancel()}
      title="Phản hồi Email cho Khách hàng"
      headerIcon="Mail"
      size="large"
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ActionButton label="Hủy bỏ" variant="ghost" iconName="Cancel" onClick={() => void handleCancel()} disabled={isSending} />
          <ActionButton label="Gửi Email" variant="full" iconName="Send" onClick={() => void handleSend()} disabled={isSending || !selectedTemplateId || !receiverEmail} loading={isSending} />
        </div>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {errorMsg && <InlineAlert type="error" message={errorMsg} />}
        {successMsg && <InlineAlert type="success" message={successMsg} />}
        <DropdownField label="Chọn Mẫu Email" options={templateOptions} value={selectedTemplateId ? String(selectedTemplateId) : undefined} onChange={(v) => void handleTemplateChange(v)} placeholder={isFetchingTemplates ? "Đang tải mẫu..." : "-- Chọn Mẫu --"} disabled={isSending || isFetchingTemplates} required />
        <CustomTextField label="Email Người nhận" value={receiverEmail} onChange={setReceiverEmail} disabled={isSending} required />
        <CustomTextField label="Tiêu đề Email" value={subject} onChange={setSubject} disabled={isSending} required />
        <Textarea label="Nội dung Email" value={body} onChange={setBody} rows={6} disabled={isSending} required />
      </div>
    </Modal>
  );
};
