import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import ConfirmDialog from "@core/ui/fields/ConfirmDialog";
import FeatureDropdownField2 from "@features/supportCatalog/components/FeatureDropdownField2";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IQuickIntakePayload } from "../../models/IIntakeRequest";
import { useIntakeSubmissionForm } from "../../viewmodels/useIntakeSubmissionForm";
import styles from "./IntakeSubmissionModal.module.scss";

export interface IIntakeSubmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  context?: WebPartContext;
  onCheckDuplicate?: (payload: Partial<IQuickIntakePayload>) => Promise<boolean>;
  onSubmit(payload: IQuickIntakePayload): Promise<void>;
}

export const IntakeSubmissionModal: React.FC<IIntakeSubmissionModalProps> = (props) => {
  const { isOpen, onClose } = props;
  const form = useIntakeSubmissionForm(props);

  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
  const ALLOWED_EXTENSIONS = /\.(png|jpe?g|gif|webp|svg|pdf|doc|docx|xls|xlsx|txt|zip|rar)$/i;

  const handleProcessFiles = (files: File[]) => {
    const validFiles: { fileName: string; fileUrl: string; isImage?: boolean; file?: File }[] = [];
    for (const f of files) {
      if (f.size > MAX_FILE_SIZE_BYTES) {
        form.setErrorMsg(`Tệp "${f.name}" vượt quá dung lượng tối đa cho phép (10MB).`);
        return;
      }
      if (!ALLOWED_EXTENSIONS.test(f.name)) {
        form.setErrorMsg(`Tệp "${f.name}" không đúng định dạng cho phép (Hình ảnh, PDF, Word, Excel, TXT, ZIP, RAR).`);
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
    form.setErrorMsg(undefined);
    form.setAttachments((prev) => [...prev, ...validFiles]);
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
    form.setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tiếp nhận Yêu cầu trực tiếp (Hotline / Trực tiếp)"
      headerIcon="Phone"
      size="fullscreen"
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ActionButton label="Hủy bỏ" variant="ghost" iconName="Cancel" onClick={onClose} disabled={form.isSubmitting} />
          <ActionButton label="Tạo Yêu cầu mới" variant="full" iconName="Add" onClick={() => void form.handleSubmit()} loading={form.isSubmitting} disabled={form.isSubmitting} />
        </div>
      }
    >
      <form onSubmit={(e) => void form.handleSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {form.errorMsg && <InlineAlert type="error" message={form.errorMsg} />}

        {/* Khách hàng - Dự án - Thiết bị - Serial */}
        <div className={styles.rowThreeCols}>
          <FeatureDropdownField2 label="Khách hàng" placeholder="-- Chọn Khách hàng --" options={form.customerOptions} value={form.selectedCustomerKey} onChange={(v) => form.setSelectedCustomerKey(v || "")} />
          <FeatureDropdownField2 label="Dự án" placeholder="-- Chọn Dự án --" options={form.projectOptions} value={form.selectedProjectKey} onChange={(v) => form.setSelectedProjectKey(v || "")} />
          <FeatureDropdownField2 label="Thiết bị" placeholder="-- Chọn Thiết bị --" options={form.assetOptions} value={form.selectedDeviceKey} onChange={(v) => form.setSelectedDeviceKey(v || "")} />
          <CustomTextField label="Số Serial" value={form.serial} onChange={form.setSerial} placeholder="Nhập số Serial..." />
        </div>

        {/* Người gửi - Email - SĐT */}
        <div className={styles.rowThreeCols}>
          <CustomTextField label="Họ và tên người gọi / người gửi *" value={form.senderName} onChange={form.setSenderName} required />
          <CustomTextField label="Email người gửi *" value={form.senderEmail} onChange={form.setSenderEmail} required />
          <CustomTextField label="Số điện thoại" value={form.senderPhone} onChange={form.setSenderPhone} placeholder="Nhập số điện thoại..." />
        </div>

        <CustomTextField label="Tiêu đề yêu cầu tiếp nhận *" value={form.subject} onChange={form.setSubject} required />
        <Textarea label="Nội dung ghi nhận cuộc gọi / tin nhắn *" value={form.content} onChange={form.setContent} rows={4} required />
        <Textarea label="Ghi chú nội bộ" value={form.note} onChange={form.setNote} rows={2} placeholder="Thêm ghi chú nội bộ (nếu có)..." />

        {/* Drag & Drop File Upload Zone */}
        <div style={{ marginTop: "12px" }}>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#323130", marginBottom: "6px" }}>
            Tệp đính kèm / ảnh màn hình sự cố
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
              {isDragging ? "Thả tập tin/hình ảnh vào đây" : "Kéo thả hoặc Bấm vào đây để đính kèm Tệp / ảnh sự cố"}
            </div>
            <div style={{ fontSize: "12px", color: "#605e5c" }}>
              Hỗ trợ tệp ảnh (.png, .jpg), tài liệu (.pdf, .docx, .xlsx, .txt, .log) - Tối đa 10MB/tệp
            </div>
          </div>

          {/* Danh sách tệp đã đính kèm */}
          {form.attachments.length > 0 && (
            <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "#605e5c" }}>
                Tệp / Hình ảnh đã đính kèm ({form.attachments.length}):
              </span>

              {/* Grid Xem trước Hình ảnh */}
              {form.attachments.some((att) => att.isImage) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                  {form.attachments
                    .filter((att) => att.isImage)
                    .map((att, idx) => {
                      const realIdx = form.attachments.findIndex((a) => a === att);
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
                          onClick={() => form.setPreviewImage(att.fileUrl)}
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
              {form.attachments.some((att) => !att.isImage) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {form.attachments
                    .filter((att) => !att.isImage)
                    .map((att, idx) => {
                      const realIdx = form.attachments.findIndex((a) => a === att);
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
        open={form.isDuplicateConfirmOpen}
        onCancel={() => form.setIsDuplicateConfirmOpen(false)}
        onConfirm={() => { if (form.pendingPayload) void form.executeSubmit(form.pendingPayload); }}
        title="Cảnh báo yêu cầu trùng lặp"
        subText="Hệ thống phát hiện đã có yêu cầu tiếp nhận tương tự. Bạn có chắc chắn muốn tiếp tục tạo yêu cầu mới này không?"
        confirmLabel="Vẫn tạo mới"
        cancelLabel="Hủy bỏ"
      />

      <Modal
        isOpen={!!form.previewImage}
        onClose={() => form.setPreviewImage(null)}
        title="Xem trước hình ảnh sự cố"
        headerIcon="RedEye"
        size="large"
        closeOnOverlayClick={true}
      >
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "8px 0" }}>
          {form.previewImage && (
            <img
              src={form.previewImage}
              alt="Review ảnh sự cố"
              style={{ maxWidth: "100%", maxHeight: "calc(80vh - 60px)", objectFit: "contain", borderRadius: "6px" }}
            />
          )}
        </div>
      </Modal>
    </Modal>
  );
};
