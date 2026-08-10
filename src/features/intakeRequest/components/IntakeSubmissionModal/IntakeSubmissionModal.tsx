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
  onCheckDuplicate?: (subject: string, content: string, sourceMessageId?: string, source?: string) => Promise<boolean>;
  onSubmit(payload: IQuickIntakePayload): Promise<void>;
}

const SOURCE_OPTIONS: IDropdownOption[] = [
  { value: "Hotline", label: "Cuộc gọi Hotline (1900-xxxx)" },
  { value: "Chat", label: "Live Chat Trực tuyến" },
  { value: "Zalo", label: "Zalo OA Doanh nghiệp" },
  { value: "Teams", label: "MS Teams Support" },
  { value: "Email", label: "Email Tiếp nhận trực tiếp" },
];

const LEVEL_OPTIONS: IDropdownOption[] = [
  { value: "Critical", label: "Critical (Khẩn cấp)" },
  { value: "High", label: "High (Cao)" },
  { value: "Medium", label: "Medium (Trung bình)" },
  { value: "Low", label: "Low (Thấp)" },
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
  const [level, setLevel] = React.useState<string>("Medium");
  const [sourceReferenceUrl, setSourceReferenceUrl] = React.useState("");
  const [sourceMessageId, setSourceMessageId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [attachments, setAttachments] = React.useState<{ fileName: string; fileUrl: string; isImage?: boolean; file?: File }[]>([]);
  const [isDragging, setIsDragging] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>();
  const [isDuplicateConfirmOpen, setIsDuplicateConfirmOpen] = React.useState(false);

  const [previewImage, setPreviewImage] = React.useState<string | null>(null);

  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
  const ALLOWED_EXTENSIONS = /\.(png|jpe?g|gif|webp|svg|pdf|doc|docx|xls|xlsx|txt|zip|rar)$/i;

  const handleProcessFiles = (files: File[]) => {
    const validFiles: { fileName: string; fileUrl: string; isImage?: boolean; file?: File }[] = [];
    for (const f of files) {
      if (f.size > MAX_FILE_SIZE_BYTES) {
        setErrorMsg(`Tệp "${f.name}" vượt quá dung lượng tối đa cho phép (10MB).`);
        return;
      }
      if (!ALLOWED_EXTENSIONS.test(f.name)) {
        setErrorMsg(`Tệp "${f.name}" không đúng định dạng cho phép (Hình ảnh, PDF, Word, Excel, TXT, ZIP, RAR).`);
        return;
      }
      const isImg = f.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name);
      validFiles.push({
        fileName: f.name,
        fileUrl: URL.createObjectURL(f),
        isImage: isImg,
        file: f,
      });
    }
    setErrorMsg(undefined);
    setAttachments((prev) => [...prev, ...validFiles]);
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
    if (senderName.trim().length > 100) {
      setErrorMsg("Họ tên người gửi không được vượt quá 100 ký tự.");
      return;
    }
    if (senderEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      setErrorMsg("Email người gửi không đúng định dạng (Ví dụ: name@company.com).");
      return;
    }
    const cleanSubject = subject.trim();
    if (!cleanSubject) {
      setErrorMsg("Vui lòng nhập Tiêu đề ngắn gọn cho yêu cầu.");
      return;
    }
    if (cleanSubject.length < 3 || cleanSubject.length > 255) {
      setErrorMsg("Tiêu đề yêu cầu phải có độ dài từ 3 đến 255 ký tự.");
      return;
    }
    const cleanContent = content.trim();
    if (!cleanContent) {
      setErrorMsg("Vui lòng nhập Nội dung cuộc gọi/tin nhắn tiếp nhận.");
      return;
    }
    if (cleanContent.length > 4000) {
      setErrorMsg("Nội dung tiếp nhận không được vượt quá 4000 ký tự.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (onCheckDuplicate) {
        const isDuplicate = await onCheckDuplicate(subject.trim(), content.trim(), sourceMessageId.trim() || undefined, source);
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
        level,
        note: note.trim() || undefined,
        sourceReferenceUrl: sourceReferenceUrl.trim() || undefined,
        sourceMessageId: sourceMessageId.trim() || undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
      });

      setSenderName("");
      setSenderEmail("");
      setSubject("");
      setContent("");
      setLevel("Medium");
      setNote("");
      setSourceReferenceUrl("");
      setSourceMessageId("");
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
            label="Mức độ nghiêm trọng"
            value={level}
            options={LEVEL_OPTIONS}
            onChange={(val) => setLevel((val as string) || "Medium")}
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
          required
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
            <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "#605e5c" }}>
                Tệp / Hình ảnh đã đính kèm ({attachments.length}):
              </span>

              {/* Grid Xem trước Hình ảnh (Image Review Thumbnails) */}
              {attachments.some((att) => att.isImage) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                  {attachments
                    .filter((att) => att.isImage)
                    .map((att, idx) => {
                      const realIdx = attachments.findIndex((a) => a === att);
                      return (
                        <div
                          key={realIdx}
                          style={{
                            position: "relative",
                            width: "84px",
                            height: "84px",
                            borderRadius: "8px",
                            overflow: "hidden",
                            border: "1px solid #bfdbfe",
                            boxShadow: "0 1px 4px rgba(0,0,0,0.12)",
                            background: "#000",
                            cursor: "pointer",
                          }}
                          onClick={() => setPreviewImage(att.fileUrl)}
                          title="Bấm để xem ảnh phóng to"
                        >
                          <img
                            src={att.fileUrl}
                            alt={att.fileName}
                            style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.9 }}
                          />
                          <div
                            style={{
                              position: "absolute",
                              inset: 0,
                              background: "rgba(0, 0, 0, 0.25)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Icon iconName="RedEye" style={{ color: "#fff", fontSize: "16px" }} />
                          </div>
                          <div
                            style={{
                              position: "absolute",
                              top: "4px",
                              right: "4px",
                              background: "rgba(239, 68, 68, 0.9)",
                              borderRadius: "50%",
                              width: "20px",
                              height: "20px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              zIndex: 5,
                            }}
                            title="Xóa hình ảnh này"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveAttachment(realIdx);
                            }}
                          >
                            <Icon iconName="Cancel" style={{ color: "#fff", fontSize: "10px" }} />
                          </div>
                          <div
                            style={{
                              position: "absolute",
                              bottom: 0,
                              left: 0,
                              right: 0,
                              background: "rgba(0,0,0,0.65)",
                              color: "#fff",
                              fontSize: "10px",
                              padding: "2px 4px",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {att.fileName}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Danh sách Tệp Tài liệu không phải Ảnh */}
              {attachments.some((att) => !att.isImage) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {attachments
                    .filter((att) => !att.isImage)
                    .map((att, idx) => {
                      const realIdx = attachments.findIndex((a) => a === att);
                      return (
                        <div
                          key={realIdx}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            background: "#eff6ff",
                            border: "1px solid #bfdbfe",
                            borderRadius: "6px",
                            padding: "6px 10px",
                            fontSize: "12px",
                            color: "#1e40af",
                          }}
                        >
                          <Icon iconName="Attach" style={{ fontSize: "14px", color: "#2563eb" }} />
                          <span style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {att.fileName}
                          </span>
                          <Icon
                            iconName="Cancel"
                            style={{ fontSize: "12px", color: "#ef4444", cursor: "pointer", marginLeft: "4px" }}
                            title="Xóa tệp đính kèm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveAttachment(realIdx);
                            }}
                          />
                        </div>
                      );
                    })}
                </div>
              )}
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

      {/* Modal Lightbox Xem trước Hình ảnh Phóng to */}
      <Modal
        isOpen={!!previewImage}
        onClose={() => setPreviewImage(null)}
        title="Xem trước hình ảnh sự cố"
        headerIcon="RedEye"
        size="large"
        closeOnOverlayClick={true}
      >
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "8px 0" }}>
          {previewImage && (
            <img
              src={previewImage}
              alt="Review ảnh sự cố"
              style={{ maxWidth: "100%", maxHeight: "calc(80vh - 60px)", objectFit: "contain", borderRadius: "6px" }}
            />
          )}
        </div>
      </Modal>
    </Modal>
  );
};
