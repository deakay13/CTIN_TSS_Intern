import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import ConfirmDialog from "@core/ui/fields/ConfirmDialog";

import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IDropdownOption } from "@core/models";
import type { TicketSeverity, TicketSource } from "@features/supportCore";

import type { IQuickIntakePayload } from "../../models/IIntakeRequest";
import styles from "./IntakeSubmissionModal.module.scss";

export interface IIntakeSubmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCheckDuplicate?: (subject: string, content: string) => Promise<boolean>;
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
  { value: "Critical", label: "P1 (Khẩn cấp)" },
  { value: "High", label: "P2 (Cao)" },
  { value: "Medium", label: "P3 (Trung bình)" },
  { value: "Low", label: "P4 (Thấp)" },
];

export const IntakeSubmissionModal: React.FC<IIntakeSubmissionModalProps> = ({
  isOpen,
  onClose,
  onCheckDuplicate,
  onSubmit,
}) => {
  const [source, setSource] = React.useState<TicketSource>("Hotline");
  const [senderName, setSenderName] = React.useState("");
  const [senderEmail, setSenderEmail] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [content, setContent] = React.useState("");
  const [severity, setSeverity] = React.useState<TicketSeverity>("Medium");
  const [sourceReferenceUrl, setSourceReferenceUrl] = React.useState("");
  const [note, setNote] = React.useState("");
  const [attachments, setAttachments] = React.useState<{ fileName: string; fileUrl: string; isImage?: boolean; file?: File }[]>([]);
  const [isDragging, setIsDragging] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>();
  const [isDuplicateConfirmOpen, setIsDuplicateConfirmOpen] = React.useState(false);

  const handleProcessFiles = (files: File[]) => {
    const newAtts = files.map((f) => {
      const isImg = f.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name);
      return {
        fileName: f.name,
        fileUrl: URL.createObjectURL(f),
        isImage: isImg,
        file: f,
      };
    });
    setAttachments((prev) => [...prev, ...newAtts]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleProcessFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);

    if (!senderName.trim()) {
      setErrorMsg("Vui lòng nhập Họ tên người gọi/người gửi.");
      return;
    }
    if (senderEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      setErrorMsg("Email người gửi không đúng định dạng (Ví dụ: name@company.com).");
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
      if (onCheckDuplicate) {
        const isDuplicate = await onCheckDuplicate(subject.trim(), content.trim());
        if (isDuplicate) {
          setIsDuplicateConfirmOpen(true);
          setIsSubmitting(false);
          return;
        }
      }

      await executeSubmit();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể kiểm tra trùng lặp.");
      setIsSubmitting(false);
    }
  };

  const executeSubmit = async () => {
    setIsSubmitting(true);
    try {
      await onSubmit({
        source,
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim() || undefined,
        subject: subject.trim(),
        content: content.trim(),
        severity,
        note: note.trim() || undefined,
        sourceReferenceUrl: sourceReferenceUrl.trim() || undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
      });

      setSenderName("");
      setSenderEmail("");
      setSubject("");
      setContent("");
      setSeverity("Medium");
      setNote("");
      setSourceReferenceUrl("");
      setAttachments([]);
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
      headerIcon="Headset"
      size="large"
      footer={footer}
      closeOnOverlayClick={false}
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

        <div className={styles.rowTwoCols}>
          <CustomTextField
            label="Họ và tên người gọi / người gửi"
            value={senderName}
            onChange={(val: string) => setSenderName(val)}
            placeholder="Ví dụ: Nguyễn Văn A (EVN)"
            required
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
          type="textarea"
          label="Nội dung ghi nhận cuộc gọi / tin nhắn"
          value={content}
          onChange={(val: string) => setContent(val)}
          placeholder="Nhập chi tiết thông tin phản ánh từ khách hàng qua cuộc gọi Hotline hoặc tin nhắn Chat..."
          rows={4}
        />

        <Textarea
          type="textarea"
          label="Ghi chú (Note)"
          value={note}
          onChange={(val: string) => setNote(val)}
          placeholder="Thêm thông tin ghi chú nội bộ (nếu có)..."
          rows={2}
        />

        {/* Drag & Drop File Upload Zone (Phong cách MDM Excel Import) */}
        <div style={{ marginTop: "12px" }}>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#323130", marginBottom: "6px" }}>
            Tệp đính kèm / Ảnh màn hình sự cố (Attachments)
          </label>
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              background: isDragging ? "#deecf9" : "#f8f9fa",
              border: isDragging ? "2px dashed #0078d4" : "1px dashed #0078d4",
              borderRadius: "8px",
              padding: "16px",
              textAlign: "center",
              cursor: "pointer",
              transition: "all 0.2s ease-in-out",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.docx,.xlsx,.txt,.log,.png,.jpg,.jpeg,.gif,.webp"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleProcessFiles(Array.from(e.target.files));
                }
              }}
              style={{ display: "none" }}
            />
            <Icon
              iconName="CloudUpload"
              style={{ fontSize: isDragging ? 32 : 26, color: "#0078d4", marginBottom: "6px" }}
            />
            <div style={{ fontSize: "14px", fontWeight: 600, color: "#323130", marginBottom: "2px" }}>
              {isDragging ? "Thả tập tin/hình ảnh vào đây" : "Kéo thả hoặc Bấm vào đây để đính kèm Tệp / Ảnh sự cố"}
            </div>
            <div style={{ fontSize: "12px", color: "#605e5c" }}>
              Hỗ trợ tệp ảnh (.png, .jpg), tài liệu (.pdf, .docx, .xlsx, .txt, .log) - Tối đa 25MB/tệp
            </div>
          </div>

          {/* Danh sách tệp đã đính kèm */}
          {attachments.length > 0 && (
            <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "#605e5c" }}>
                Tệp/Hình ảnh đã đính kèm ({attachments.length}):
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {attachments.map((att, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      background: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      borderRadius: "6px",
                      padding: "4px 8px",
                      fontSize: "12px",
                      color: "#1e40af",
                    }}
                  >
                    <Icon iconName={att.isImage ? "FileImage" : "Attach"} style={{ fontSize: "14px", color: "#2563eb" }} />
                    <span style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {att.fileName}
                    </span>
                    <Icon
                      iconName="Cancel"
                      style={{ fontSize: "11px", color: "#ef4444", cursor: "pointer", marginLeft: "4px" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveAttachment(idx);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={isDuplicateConfirmOpen}
        title="Xác nhận tạo trùng lặp"
        subText="Phát hiện phiếu tiếp nhận có nội dung tương tự được tạo trong 24h qua. Bạn có chắc chắn muốn tiếp tục tạo phiếu mới không?"
        confirmLabel="Tạo mới"
        cancelLabel="Hủy bỏ"
        onConfirm={() => {
          setIsDuplicateConfirmOpen(false);
          void executeSubmit();
        }}
        onCancel={() => setIsDuplicateConfirmOpen(false)}
        confirmDisabled={isSubmitting}
      />
    </Modal>
  );
};
