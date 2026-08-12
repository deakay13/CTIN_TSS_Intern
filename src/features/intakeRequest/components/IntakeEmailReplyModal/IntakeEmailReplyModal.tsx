import * as React from "react";
import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import { EMAIL_TEMPLATE_TYPES, type EmailTemplateType } from "@features/dynamicForms/models/emailTemplate";
import { getEmailTemplateTypeLabel } from "@features/dynamicForms/components/frmUiLabels";
import { Modal } from "@core/ui/Modal/Modal";
import { ModalPrimaryButton, ModalSecondaryButton } from "@core/ui/Modal/ModalButtons";
import DropdownField from "@core/ui/fields/DropdownField";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert/InlineAlert";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import SharePointEmailTemplateRepository from "@features/dynamicForms/repositories/SharePointEmailTemplateRepository";
import { RuntimeEmailTemplateService } from "@features/dynamicForms";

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

const TEMPLATE_OPTIONS = EMAIL_TEMPLATE_TYPES.map((type) => ({
  value: type,
  label: getEmailTemplateTypeLabel(type),
}));

export const IntakeEmailReplyModal: React.FC<IIntakeEmailReplyModalProps> = ({
  isOpen, context, intakeId, ticketId, ticketCode, customerEmail = "", customerName = "", onClose, onSuccess,
}) => {
  const [selectedTemplate, setSelectedTemplate] = React.useState<EmailTemplateType>();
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
      setSelectedTemplate(undefined);
      setSubject("");
      setBody("");
      setErrorMsg(undefined);
      setSuccessMsg(undefined);
    }
  }, [isOpen, customerEmail, customerName]);

  const runtimeEmailService = React.useMemo(() => {
    if (!context) return undefined;
    const repo = new SharePointEmailTemplateRepository(context);
    return new RuntimeEmailTemplateService(repo);
  }, [context]);

  const handleTemplateChange = async (type: string | undefined) => {
    const tmplType = type as EmailTemplateType | undefined;
    setSelectedTemplate(tmplType);
    if (!tmplType) {
      setSubject("");
      setBody("");
      return;
    }

    if (!runtimeEmailService) {
      setErrorMsg("Không thể tải mẫu email vì thiếu context hệ thống.");
      return;
    }

    setIsSending(true);
    setErrorMsg(undefined);
    try {
      const refCode = ticketCode || (intakeId ? `INT-${intakeId}` : "");
      const rendered = await runtimeEmailService.resolveAndRender({
        templateType: tmplType,
        variables: {
          TicketNumber: refCode,
          RequesterName: receiverName || "Khách hàng",
          RequesterEmail: receiverEmail,
        },
      });
      setSubject(rendered.subject);
      setBody(rendered.body);
    } catch (err: any) {
      setErrorMsg(err.message || "Lỗi khi lấy mẫu email.");
      setSubject("");
      setBody("");
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async () => {
    if (!selectedTemplate || !receiverEmail || !subject || !body) {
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
          <ModalPrimaryButton onClick={() => void handleSend()} disabled={isSending || !selectedTemplate || !receiverEmail} loading={isSending}>Gửi Email</ModalPrimaryButton>
        </div>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {errorMsg && <InlineAlert type="error" message={errorMsg} />}
        {successMsg && <InlineAlert type="success" message={successMsg} />}
        <DropdownField label="Chọn Mẫu Email" options={TEMPLATE_OPTIONS} value={selectedTemplate} onChange={(v) => void handleTemplateChange(v)} placeholder="-- Chọn Mẫu --" disabled={isSending} required />
        <CustomTextField label="Email Người nhận" value={receiverEmail} onChange={setReceiverEmail} disabled={isSending} required />
        <CustomTextField label="Tiêu đề Email" value={subject} onChange={setSubject} disabled={isSending} required />
        <CustomTextField label="Nội dung Email" multiline rows={8} value={body} onChange={setBody} disabled={isSending} required />
      </div>
    </Modal>
  );
};
