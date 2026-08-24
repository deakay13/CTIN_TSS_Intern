import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import FeatureDropdownField2 from "@features/supportCatalog/components/FeatureDropdownField2";
import type { IDropdownOption } from "@core/models";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IIntakeUpdatePayload, IIntakeRequest } from "../../models/IIntakeRequest";
import { useIntakeEditForm } from "../../viewmodels/useIntakeEditForm";
import { ProjectDevicePicker } from "../IntakeSubmissionModal/ProjectDevicePicker";
import styles from "./IntakeEditModal.module.scss";

export interface IIntakeEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  context?: WebPartContext;
  item?: IIntakeRequest;
  onUpdate(payload: IIntakeUpdatePayload): Promise<void>;
}

export const IntakeEditModal: React.FC<IIntakeEditModalProps> = (props) => {
  const { isOpen, onClose, item } = props;
  const form = useIntakeEditForm(props);

  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
  const ALLOWED_EXTENSIONS = /\.(png|jpe?g|gif|webp|svg|pdf|doc|docx|xls|xlsx|txt|zip|rar)$/i;

  const serialOptions = React.useMemo<IDropdownOption[]>(() => {
    const list: IDropdownOption[] = [];
    form.assetOptions.forEach((a) => {
      if (a.serial && !list.some((s) => s.value === a.serial)) {
        list.push({ value: a.serial, label: a.name ? `${a.serial} (${a.name})` : a.serial });
      }
    });
    return list;
  }, [form.assetOptions]);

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
    form.setNewAttachments((prev) => [...prev, ...validFiles]);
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

  const handleRemoveNewAttachment = (index: number) => {
    form.setNewAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveExistingAttachment = (fileName: string) => {
    form.setDeletedAttachmentNames((prev) => [...prev, fileName]);
    form.setExistingAttachments((prev) => prev.filter((a) => a.fileName !== fileName));
  };

  if (!item) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Bổ sung thông tin Yêu cầu ${item.intakeCode || item.requestNumber || `#${item.id}`}`}
      headerIcon="Edit"
      size="large"
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ActionButton label="Hủy bỏ" variant="ghost" iconName="Cancel" onClick={onClose} disabled={form.isSubmitting} />
          <ActionButton label="Lưu thay đổi" variant="full" iconName="Save" onClick={() => void form.handleSubmit()} loading={form.isSubmitting} disabled={form.isSubmitting} />
        </div>
      }
    >
      <form onSubmit={(e) => void form.handleSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {form.errorMsg && <InlineAlert type="error" message={form.errorMsg} />}

        {/* Hàng 1: Người gửi - Email - SĐT (Đưa lên đầu) */}
        <div className={styles.rowThreeCols}>
          <CustomTextField label="Họ và tên người gửi" value={form.senderName} onChange={form.setSenderName} required />
          <CustomTextField label="Email người gửi" value={form.senderEmail} onChange={form.setSenderEmail} required />
          <CustomTextField label="Số điện thoại" value={form.senderPhone} onChange={form.setSenderPhone} placeholder="Nhập số điện thoại..." />
        </div>

        {/* Hàng 2: Khách hàng - Dự án - Thiết bị - Serial */}
        <div className={styles.rowThreeCols}>
          <FeatureDropdownField2
            label="Khách hàng"
            searchable={true}
            placeholder="Chọn KH..."
            options={form.customerOptions}
            value={form.selectedCustomerKey}
            onChange={(v) => form.setSelectedCustomerKey(v || "")}
          />
          <FeatureDropdownField2
            label="Dự án"
            searchable={true}
            placeholder={form.selectedCustomerKey ? "Chọn Dự án..." : "Chọn KH trước..."}
            options={form.projectOptions}
            value={form.selectedProjectKey}
            onChange={(v) => form.setSelectedProjectKey(v || "")}
          />
          <ProjectDevicePicker
            projectKey={form.selectedProjectKey}
            value={form.selectedDeviceKey}
            disabled={!form.selectedProjectKey}
            loadOptions={form.loadProjectDeviceOptions}
            onChange={form.handleDeviceChange}
          />
          <FeatureDropdownField2
            label="Số Serial"
            searchable={true}
            allowFreeForm={true}
            placeholder="Nhập Serial..."
            options={serialOptions}
            value={form.serial}
            onChange={(v) => form.setSerial(v || "")}
          />
        </div>

        <CustomTextField label="Tiêu đề yêu cầu tiếp nhận" value={form.subject} onChange={form.setSubject} required />
        <Textarea label="Nội dung chi tiết" value={form.content} onChange={form.setContent} rows={4} required />
        <Textarea label="Ghi chú nội bộ" value={form.note} onChange={form.setNote} rows={2} placeholder="Thêm ghi chú..." />

        {/* Drag & Drop File Upload Zone - Adaptive Dropzone */}
        <div style={{ marginTop: "12px" }}>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#323130", marginBottom: "6px" }}>
            Tệp đính kèm bổ sung
          </label>

          {/* Danh sách tệp đã đính kèm hiện tại */}
          {form.existingAttachments.length > 0 && (
            <div style={{ marginBottom: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "#605e5c" }}>
                Tệp đính kèm hiện có ({form.existingAttachments.length}):
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {form.existingAttachments.map((att, idx) => (
                  <div key={idx} style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: "6px", padding: "4px 8px", fontSize: "12px" }}>
                    <Icon iconName="Attach" style={{ fontSize: "14px", color: "#605e5c" }} />
                    <a href={att.fileUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#323130", textDecoration: "none", maxWidth: "220px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={att.fileName}>
                      {att.fileName}
                    </a>
                    <Icon
                      iconName="Cancel"
                      style={{ fontSize: "12px", color: "#8a8886", cursor: "pointer", marginLeft: "4px" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveExistingAttachment(att.fileName);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Danh sách tệp mới đính kèm thêm */}
          {form.newAttachments.length > 0 && (
            <div style={{ marginBottom: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "#0078d4" }}>
                Tệp mới đính kèm thêm ({form.newAttachments.length}):
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {form.newAttachments.map((att, idx) => (
                  <div key={idx} style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#eff6fc", border: "1px solid #0078d4", borderRadius: "6px", padding: "4px 8px", fontSize: "12px" }}>
                    <Icon iconName={att.isImage ? "FileImage" : "Attach"} style={{ fontSize: "14px", color: "#0078d4" }} />
                    <span style={{ color: "#0078d4", maxWidth: "220px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={att.fileName}>
                      {att.fileName}
                    </span>
                    <Icon
                      iconName="Cancel"
                      style={{ fontSize: "12px", color: "#0078d4", cursor: "pointer", marginLeft: "4px" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveNewAttachment(idx);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Khung Dropzone: Lớn khi chưa có tệp, Thu gọn (Compact) khi đã có >= 1 tệp */}
          {(() => {
            const hasAttachments = form.existingAttachments.length > 0 || form.newAttachments.length > 0;
            return (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                style={
                  hasAttachments
                    ? {
                        background: isDragging ? "#deecf9" : "#f8f9fa",
                        border: isDragging ? "2px dashed #0078d4" : "1px dashed #0078d4",
                        borderRadius: "6px",
                        padding: "8px 12px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "8px",
                        cursor: "pointer",
                        transition: "all 0.2s ease-in-out",
                      }
                    : {
                        background: isDragging ? "#deecf9" : "#f8f9fa",
                        border: isDragging ? "2px dashed #0078d4" : "1px dashed #0078d4",
                        borderRadius: "8px",
                        padding: "16px",
                        textAlign: "center",
                        cursor: "pointer",
                        transition: "all 0.2s ease-in-out",
                      }
                }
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
                {hasAttachments ? (
                  <>
                    <Icon
                      iconName="CloudUpload"
                      style={{ fontSize: 16, color: "#0078d4" }}
                    />
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "#0078d4" }}>
                      {isDragging ? "Thả tập tin/hình ảnh vào đây" : "Kéo thả thêm tệp hoặc Bấm vào đây để chọn thêm..."}
                    </span>
                    <span style={{ fontSize: "11px", color: "#605e5c" }}>
                      (Tối đa 10MB/tệp)
                    </span>
                  </>
                ) : (
                  <>
                    <Icon
                      iconName="CloudUpload"
                      style={{ fontSize: isDragging ? 32 : 26, color: "#0078d4", marginBottom: "6px" }}
                    />
                    <div style={{ fontSize: "14px", fontWeight: 600, color: "#323130", marginBottom: "2px" }}>
                      {isDragging ? "Thả tập tin/hình ảnh vào đây" : "Kéo thả hoặc Bấm vào đây để đính kèm Tệp bổ sung"}
                    </div>
                    <div style={{ fontSize: "12px", color: "#605e5c" }}>
                      Hỗ trợ tệp ảnh (.png, .jpg), tài liệu (.pdf, .docx, .xlsx, .txt, .log) - Tối đa 10MB/tệp
                    </div>
                  </>
                )}
              </div>
            );
          })()}
        </div>
      </form>
    </Modal>
  );
};
