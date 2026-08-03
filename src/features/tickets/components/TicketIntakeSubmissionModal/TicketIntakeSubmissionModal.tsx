import * as React from "react";

import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IDropdownOption } from "@core/models";
import type { TicketSeverity, TicketSource } from "@features/supportCore";

import type { IQuickIntakePayload } from "../../models/IIntakeRequest";
import styles from "./TicketIntakeSubmissionModal.module.scss";

export interface ITicketIntakeSubmissionModalProps {
  isOpen: boolean;
  onClose(): void;
  onSubmit(payload: IQuickIntakePayload): Promise<void>;
}

const SOURCE_OPTIONS: IDropdownOption[] = [
  { value: "Hotline", label: "Cuộc gọi Hotline (1900-xxxx)" },
  { value: "Chat", label: "Live Chat Trực tuyến" },
  { value: "Zalo", label: "Zalo OA Doanh nghiệp" },
  { value: "Teams", label: "MS Teams Support" },
  { value: "Email", label: "Email Tiếp nhận trực tiếp" },
];

const SEVERITY_OPTIONS: IDropdownOption[] = [
  { value: "Critical", label: "Khẩn cấp (Critical) - Gián đoạn diện rộng" },
  { value: "High", label: "Cao (High) - Ảnh hưởng dịch vụ lớn" },
  { value: "Medium", label: "Trung bình (Medium) - Hỗ trợ kỹ thuật thường" },
  { value: "Low", label: "Thấp (Low) - Tư vấn / Yêu cầu thông tin" },
];

export const TicketIntakeSubmissionModal: React.FC<ITicketIntakeSubmissionModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [source, setSource] = React.useState<TicketSource>("Hotline");
  const [senderName, setSenderName] = React.useState("");
  const [senderPhone, setSenderPhone] = React.useState("");
  const [senderEmail, setSenderEmail] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [content, setContent] = React.useState("");
  const [severity, setSeverity] = React.useState<TicketSeverity>("Medium");

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);

    if (!senderName.trim()) {
      setErrorMsg("Vui lòng nhập Họ tên người gọi/người gửi.");
      return;
    }
    if (!subject.trim()) {
      setErrorMsg("Vui lòng nhập Tiêu đề ngắn gọn cho yêu cầu.");
      return;
    }
    if (!content.trim()) {
      setErrorMsg("Vui lòng nhập Nội dung cuộc gọi/tin nhắn tiếp nhận.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        source,
        senderName: senderName.trim(),
        senderPhone: senderPhone.trim() || undefined,
        senderEmail: senderEmail.trim() || undefined,
        subject: subject.trim(),
        content: content.trim(),
        severity,
      });

      setSenderName("");
      setSenderPhone("");
      setSenderEmail("");
      setSubject("");
      setContent("");
      setSeverity("Medium");
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể tạo tiếp nhận.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const footer = (
    <div className={styles.modalFooter}>
      <ActionButton
        iconName="Cancel"
        label="Hủy bỏ"
        variant="ghost"
        onClick={onClose}
        disabled={isSubmitting}
      />
      <ActionButton
        iconName="CheckMark"
        label={isSubmitting ? "Đang ghi nhận..." : "Ghi nhận Yêu cầu"}
        variant="full"
        onClick={() => void handleSubmit()}
        disabled={isSubmitting}
      />
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tiếp Nhận Trực Tiếp Cuộc Gọi Hotline / Chat"
      headerIcon="Phone"
      size="large"
      footer={footer}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className={styles.formBody}>
        {errorMsg && (
          <div className={styles.alertRow}>
            <InlineAlert type="error" message={errorMsg} />
          </div>
        )}

        <div className={styles.rowTwoCols}>
          <DropdownField
            label="Kênh tiếp nhận"
            value={source}
            options={SOURCE_OPTIONS}
            onChange={(val) => setSource((val as TicketSource) || "Hotline")}
            required
          />
          <DropdownField
            label="Mức độ ưu tiên"
            value={severity}
            options={SEVERITY_OPTIONS}
            onChange={(val) => setSeverity((val as TicketSeverity) || "Medium")}
            required
          />
        </div>

        <div className={styles.rowThreeCols}>
          <CustomTextField
            label="Họ và tên người gọi / người gửi"
            value={senderName}
            onChange={(val: string) => setSenderName(val)}
            placeholder="Ví dụ: Nguyễn Văn A (EVN)"
            required
          />
          <CustomTextField
            label="Số điện thoại liên hệ"
            value={senderPhone}
            onChange={(val: string) => setSenderPhone(val)}
            placeholder="090x xxx xxx"
          />
          <CustomTextField
            label="Email người gửi"
            value={senderEmail}
            onChange={(val: string) => setSenderEmail(val)}
            placeholder="nguyenvana@evn.com.vn"
          />
        </div>

        <CustomTextField
          label="Tiêu đề yêu cầu tiếp nhận"
          value={subject}
          onChange={(val: string) => setSubject(val)}
          placeholder="Ví dụ: Gọi Hotline báo gián đoạn kênh leased line Nam Định"
          required
        />

        <Textarea
          label="Nội dung ghi nhận cuộc gọi / tin nhắn"
          value={content}
          onChange={(val: string) => setContent(val)}
          placeholder="Nhập chi tiết thông tin phản ánh từ khách hàng qua cuộc gọi Hotline hoặc tin nhắn Chat..."
          rows={4}
        />
      </form>
    </Modal>
  );
};
