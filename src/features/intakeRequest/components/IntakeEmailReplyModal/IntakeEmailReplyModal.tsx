import * as React from "react";
import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import { type EmailTemplateType, type IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";
import { Modal } from "@core/ui/Modal/Modal";
import { ModalPrimaryButton, ModalSecondaryButton } from "@core/ui/Modal/ModalButtons";
import DropdownField from "@core/ui/fields/DropdownField";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert/InlineAlert";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import SharePointEmailTemplateRepository from "@features/dynamicForms/repositories/SharePointEmailTemplateRepository";
import { renderEmailVariables } from "@features/dynamicForms/services/policies/emailVariablePolicy";

export interface IIntakeEmailReplyModalProps {
  isOpen: boolean;
  context?: WebPartContext;
  intakeId?: number;
  ticketId?: number;
  ticketCode?: string;
  customerEmail?: string;
  customerName?: string;
  onClose: () => void;
  onSuccess?: () => void;
}


export const IntakeEmailReplyModal: React.FC<IIntakeEmailReplyModalProps> = ({
  isOpen, context, intakeId, ticketId, ticketCode, customerEmail = "", customerName = "", onClose, onSuccess,
}) => {
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<number>();
  const [templates, setTemplates] = React.useState<readonly IEmailTemplate[]>([]);
  const [isFetchingTemplates, setIsFetchingTemplates] = React.useState(false);
  const [receiverEmail, setReceiverEmail] = React.useState(customerEmail);
  const [receiverName, setReceiverName] = React.useState(customerName);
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
          .then((data) => setTemplates(data || []))
          .catch((err) => setErrorMsg("Lỗi khi tải danh sách mẫu email."))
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
      setSubject("");
      setBody("");
      return;
    }

    const template = templates.find(t => t.id === id);
    if (!template) return;

    setErrorMsg(undefined);
    try {
      const refCode = ticketCode || (intakeId ? `INT-${intakeId}` : "");
      const variables = {
        TicketNumber: refCode,
        RequesterName: receiverName || "Khách hàng",
        RequesterEmail: receiverEmail,
      };
      
      const renderedSubject = renderEmailVariables(template.subject, variables);
      const renderedBody = renderEmailVariables(template.body, variables);
      
      setSubject(renderedSubject.value);
      setBody(renderedBody.value);
    } catch (err: any) {
      setErrorMsg("Lỗi khi kết xuất mẫu email.");
      setSubject("");
      setBody("");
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
      setSuccessMsg("Gửi Email phản hồi thành công!");
      if (onSuccess) onSuccess();
      setTimeout(() => { onClose(); }, 1200);
    } catch (err: any) {
      setErrorMsg(err.message || "Gửi email thất bại.");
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
    <Modal isOpen={isOpen} onClose={() => void handleCancel()} title="Phản hồi Email cho Khách hàng" headerIcon="Mail" size="large"
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ModalSecondaryButton onClick={() => void handleCancel()} disabled={isSending}>Huỷ bỏ</ModalSecondaryButton>
          <ModalPrimaryButton onClick={() => void handleSend()} disabled={isSending || !selectedTemplateId || !receiverEmail} loading={isSending}>Gửi Email</ModalPrimaryButton>
        </div>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {errorMsg && <InlineAlert type="error" message={errorMsg} />}
        {successMsg && <InlineAlert type="success" message={successMsg} />}
        <DropdownField label="Chọn Mẫu Email" options={templateOptions} value={selectedTemplateId ? String(selectedTemplateId) : undefined} onChange={(v) => void handleTemplateChange(v)} placeholder={isFetchingTemplates ? "Đang tải mẫu..." : "-- Chọn Mẫu --"} disabled={isSending || isFetchingTemplates} required />
        <CustomTextField label="Email Người nhận" value={receiverEmail} onChange={setReceiverEmail} disabled={isSending} required />
        <CustomTextField label="Tiêu đề Email" value={subject} onChange={setSubject} disabled={isSending} required />
        <CustomTextField label="Nội dung Email" multiline rows={8} value={body} onChange={setBody} disabled={isSending} required />
      </div>
    </Modal>
  );
};
