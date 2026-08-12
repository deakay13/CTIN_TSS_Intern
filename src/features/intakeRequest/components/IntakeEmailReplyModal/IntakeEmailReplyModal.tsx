import * as React from "react";
import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import { EMAIL_TEMPLATE_TYPES, type EmailTemplateType } from "@features/dynamicForms/models/emailTemplate";
import { getEmailTemplateTypeLabel } from "@features/dynamicForms/components/frmUiLabels";

import { Modal } from "@core/ui/Modal/Modal";
import { ModalPrimaryButton, ModalSecondaryButton } from "@core/ui/Modal/ModalButtons";
import DropdownField from "@core/ui/fields/DropdownField";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert/InlineAlert";

export interface IIntakeEmailReplyModalProps {
  isOpen: boolean;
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
  isOpen,
  intakeId,
  ticketId,
  ticketCode,
  customerEmail = "",
  customerName = "",
  onClose,
  onSuccess,
}) => {
  const [selectedTemplate, setSelectedTemplate] = React.useState<EmailTemplateType>();
  const [receiverEmail, setReceiverEmail] = React.useState(customerEmail);
  const [receiverName, setReceiverName] = React.useState(customerName);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();
  const [successMsg, setSuccessMsg] = React.useState<string>();

  const [isFetchingIntake, setIsFetchingIntake] = React.useState(false);

  React.useEffect(() => {
    if (isOpen && intakeId) {
      const fetchIntake = async () => {
        setIsFetchingIntake(true);
        try {
          // Import dynamic to avoid top-level dependencies if needed, or just use the repository
          const { IntakeRequestRepository } = await import("../../repositories/IntakeRequestRepository");
          const repo = new IntakeRequestRepository();
          const intake = await repo.getIntakeById(intakeId);
          if (intake) {
            setReceiverEmail(intake.senderEmail || customerEmail);
            setReceiverName(intake.senderName || customerName);
          }
        } catch (error) {
          console.error("Failed to fetch intake for email modal:", error);
        } finally {
          setIsFetchingIntake(false);
        }
      };
      void fetchIntake();
    }
  }, [isOpen, intakeId, customerEmail, customerName]);

  // In a full implementation, selecting a template would fetch its text and replace variables.
  // For now, we mock basic template population.
  const handleTemplateChange = (val: string) => {
    if (!val) return;
    const type = val as EmailTemplateType;
    setSelectedTemplate(type);
    
    const option = TEMPLATE_OPTIONS.find(o => o.value === val);
    
    // Auto-fill basic content based on template
    const displayTicket = ticketCode || ticketId || "NEW";
    setSubject(`[Ticket ${displayTicket}] Phản hồi yêu cầu tiếp nhận - ${option?.label || type}`);
    setBody(`Kính gửi anh/chị ${receiverName || "Khách hàng"},\n\nChúng tôi đã tiếp nhận yêu cầu của anh/chị (Mã Ticket: ${displayTicket}).\n\nTrân trọng,\nĐội ngũ Hỗ trợ`);
  };

  const handleSend = async () => {
    setErrorMsg(undefined);
    setSuccessMsg(undefined);

    if (!receiverEmail.trim() || !subject.trim() || !body.trim()) {
      setErrorMsg("Vui lòng điền đầy đủ Email người nhận, Tiêu đề và Nội dung.");
      return;
    }

    setIsSending(true);
    try {
      const emailService = new PowerAutomateEmailService({} as any); // Context is not strictly needed for PowerAutomateEmailService in its current form
      const success = await emailService.sendEmail({
        receiver: { email: receiverEmail.trim(), name: receiverName.trim() || receiverEmail.trim() },
        subject: subject.trim(),
        emailContent: body.trim().replace(/\n/g, "<br/>"), // convert newlines to HTML breaks for PA
      });

      if (success) {
        setSuccessMsg("Gửi Email phản hồi thành công!");
        
        // Log to NotificationLogs (Integration Logs)
        try {
          const { default: IntakeLogRepository } = await import("../../repositories/IntakeLogRepository");
          const logRepo = new IntakeLogRepository();
          await logRepo.addNotificationLog({
            status: "Success",
            channel: "Email",
            ticketId: ticketId,
            intakeId: intakeId,
            sourceModule: "Intake",
            actionType: "ReplyEmail",
            idempotencyKey: `Intake-ReplyEmail-${intakeId || ticketId}-${Date.now()}`,
            entityKey: `Intake-${intakeId || ticketId}`,
            recipientsJson: JSON.stringify({ email: receiverEmail, name: receiverName }),
          });
        } catch (logErr) {
          console.error("Failed to write notification log:", logErr);
        }

        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1500);
      } else {
        setErrorMsg("Gửi Email thất bại. Vui lòng thử lại sau.");
      }
    } catch (error: any) {
      setErrorMsg(error.message || "Lỗi hệ thống khi gửi Email.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Gửi Email Phản hồi Khách hàng"
      size="large"
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ModalSecondaryButton onClick={onClose} disabled={isSending}>
            Huỷ bỏ
          </ModalSecondaryButton>
          <ModalPrimaryButton
            onClick={() => void handleSend()}
            disabled={isSending || !selectedTemplate || !receiverEmail}
            loading={isSending}
          >
            Gửi Email
          </ModalPrimaryButton>
        </div>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {errorMsg && <InlineAlert type="error" message={errorMsg} />}
        {successMsg && <InlineAlert type="success" message={successMsg} />}

        <DropdownField
          label="Chọn Mẫu Email"
          options={TEMPLATE_OPTIONS}
          value={selectedTemplate}
          onChange={handleTemplateChange}
          placeholder="-- Chọn Mẫu --"
          disabled={isSending}
          required
        />

        <CustomTextField
          label="Email Người nhận"
          value={receiverEmail}
          onChange={setReceiverEmail}
          disabled={isSending}
          required
        />

        <CustomTextField
          label="Tiêu đề Email"
          value={subject}
          onChange={setSubject}
          disabled={isSending}
          required
        />

        <CustomTextField
          label="Nội dung Email"
          multiline
          rows={8}
          value={body}
          onChange={setBody}
          disabled={isSending}
          required
        />
      </div>
    </Modal>
  );
};
