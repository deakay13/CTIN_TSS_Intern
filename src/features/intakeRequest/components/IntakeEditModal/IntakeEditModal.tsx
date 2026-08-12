import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import FeatureDropdownField2 from "@features/supportCatalog/components/FeatureDropdownField2";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IIntakeUpdatePayload, IIntakeRequest } from "../../models/IIntakeRequest";
import { useIntakeEditForm } from "../../viewmodels/useIntakeEditForm";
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

  if (!item) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Bổ sung thông tin Yêu cầu ${item.intakeCode || item.requestNumber || `#${item.id}`}`}
      headerIcon="Edit"
      size="fullscreen"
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

        {/* Khách hàng - Dự án - Thiết bị - Serial */}
        <div className={styles.rowThreeCols}>
          <FeatureDropdownField2 label="Khách hàng" placeholder="-- Chọn Khách hàng --" options={form.customerOptions} value={form.selectedCustomerKey} onChange={(v) => form.setSelectedCustomerKey(v || "")} />
          <FeatureDropdownField2 label="Dự án" placeholder="-- Chọn Dự án --" options={form.projectOptions} value={form.selectedProjectKey} onChange={(v) => form.setSelectedProjectKey(v || "")} />
          <FeatureDropdownField2 label="Thiết bị" placeholder="-- Chọn Thiết bị --" options={form.assetOptions} value={form.selectedDeviceKey} onChange={(v) => form.setSelectedDeviceKey(v || "")} />
          <CustomTextField label="Số Serial" value={form.serial} onChange={form.setSerial} placeholder="Nhập số Serial..." />
        </div>

        {/* Người gửi - Email - SĐT */}
        <div className={styles.rowThreeCols}>
          <CustomTextField label="Họ và tên người gửi *" value={form.senderName} onChange={form.setSenderName} required />
          <CustomTextField label="Email người gửi *" value={form.senderEmail} onChange={form.setSenderEmail} required />
          <CustomTextField label="Số điện thoại" value={form.senderPhone} onChange={form.setSenderPhone} placeholder="Nhập số điện thoại..." />
        </div>

        <CustomTextField label="Tiêu đề yêu cầu tiếp nhận *" value={form.subject} onChange={form.setSubject} required />
        <Textarea label="Nội dung chi tiết *" value={form.content} onChange={form.setContent} rows={4} required />
        <Textarea label="Ghi chú nội bộ" value={form.note} onChange={form.setNote} rows={2} placeholder="Thêm ghi chú..." />

        {/* Attachments Section */}
        {form.existingAttachments.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ fontSize: "12px", fontWeight: 600, color: "#605e5c" }}>Tệp đính kèm hiện có ({form.existingAttachments.length}):</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {form.existingAttachments.map((att, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f3f2f1", padding: "4px 8px", borderRadius: "4px", fontSize: "12px" }}>
                  <Icon iconName="Attach" />
                  <a href={att.fileUrl} target="_blank" rel="noopener noreferrer">{att.fileName}</a>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      <Modal isOpen={!!form.previewImage} onClose={() => form.setPreviewImage(null)} title="Xem trước hình ảnh" size="large">
        <div style={{ display: "flex", justifyContent: "center", padding: "8px" }}>
          {form.previewImage && <img src={form.previewImage} alt="Preview" style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain" }} />}
        </div>
      </Modal>
    </Modal>
  );
};
