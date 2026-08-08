import * as React from "react";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IDropdownOption } from "@core/models";
import type { TicketSeverity, TicketSource } from "@features/supportCore";

import type { IIntakeUpdatePayload, IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeEditModal.module.scss";

export interface IIntakeEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  item?: IIntakeRequest;
  onUpdate(payload: IIntakeUpdatePayload): Promise<void>;
}

const SOURCE_OPTIONS: IDropdownOption[] = [
  { value: "Hotline", label: "Cuộc gọi Hotline (1900-xxxx)" },
  { value: "Chat", label: "Live Chat Trực tuyến" },
  { value: "Zalo", label: "Zalo OA Doanh nghiệp" },
  { value: "Teams", label: "MS Teams Support" },
  { value: "Email", label: "Email Tiếp nhận trực tiếp" },
  { value: "Portal", label: "Portal Web" },
];

const SEVERITY_OPTIONS: IDropdownOption[] = [
  { value: "Critical", label: "Khẩn cấp (Critical) - Gián đoạn diện rộng" },
  { value: "High", label: "Cao (High) - Ảnh hưởng dịch vụ lớn" },
  { value: "Medium", label: "Trung bình (Medium) - Hỗ trợ kỹ thuật thường" },
  { value: "Low", label: "Thấp (Low) - Tư vấn / Yêu cầu thông tin" },
];

export const IntakeEditModal: React.FC<IIntakeEditModalProps> = ({
  isOpen,
  onClose,
  item,
  onUpdate,
}) => {
  const [source, setSource] = React.useState<TicketSource>("Hotline");
  const [senderName, setSenderName] = React.useState("");
  const [senderEmail, setSenderEmail] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [content, setContent] = React.useState("");
  const [severity, setSeverity] = React.useState<TicketSeverity>("Medium");
  const [sourceReferenceUrl, setSourceReferenceUrl] = React.useState("");
  const [note, setNote] = React.useState("");

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>();

  React.useEffect(() => {
    if (isOpen && item) {
      setSource((item.source as TicketSource) || "Portal");
      setSenderName(item.senderName || "");
      setSenderEmail(item.senderEmail || "");
      setSubject(item.subject || "");
      setContent(item.bodyOriginal || item.content || "");
      setSeverity((item.severity as TicketSeverity) || "Medium");
      setSourceReferenceUrl(item.sourceReferenceUrl || "");
      setNote(item.note || item.notes || "");
      setErrorMsg(undefined);
    }
  }, [isOpen, item]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!item) return;
    setErrorMsg(undefined);

    if (!senderName.trim()) {
      setErrorMsg("Vui lòng nhập Họ tên người gửi.");
      return;
    }
    if (senderEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      setErrorMsg("Email người gửi không đúng định dạng.");
      return;
    }
    if (!subject.trim()) {
      setErrorMsg("Vui lòng nhập Tiêu đề yêu cầu.");
      return;
    }
    if (!content.trim()) {
      setErrorMsg("Vui lòng nhập Nội dung ghi nhận.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onUpdate({
        intakeId: item.id,
        source,
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim() || undefined,
        subject: subject.trim(),
        content: content.trim(),
        severity,
        sourceReferenceUrl: sourceReferenceUrl.trim() || undefined,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể cập nhật thông tin.");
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
        iconName="Save"
        label={isSubmitting ? "Đang lưu..." : "Lưu thay đổi"}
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
      title={`Bổ sung thông tin Yêu cầu ${item?.requestNumber || ""}`}
      headerIcon="Edit"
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
            onChange={(val) => setSource((val as TicketSource) || "Portal")}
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

        <div className={styles.rowTwoCols}>
          <CustomTextField
            label="Họ và tên người gọi / người gửi"
            value={senderName}
            onChange={(val: string) => setSenderName(val)}
            required
          />
          <CustomTextField
            label="Email người gửi"
            value={senderEmail}
            onChange={(val: string) => setSenderEmail(val)}
          />
        </div>

        <CustomTextField
          label="Tiêu đề yêu cầu tiếp nhận"
          value={subject}
          onChange={(val: string) => setSubject(val)}
          required
        />

        <Textarea
          label="Nội dung ghi nhận cuộc gọi / tin nhắn"
          value={content}
          onChange={(val: string) => setContent(val)}
          rows={5}
        />

        <CustomTextField
          label="Đường dẫn liên kết tham chiếu (SourceReferenceUrl)"
          value={sourceReferenceUrl}
          onChange={(val: string) => setSourceReferenceUrl(val)}
          placeholder="https://..."
        />

        <Textarea
          label="Ghi chú nội bộ (Note)"
          value={note}
          onChange={(val: string) => setNote(val)}
          rows={3}
          placeholder="Thêm thông tin ghi chú nội bộ (nếu có)..."
        />
      </form>
    </Modal>
  );
};
