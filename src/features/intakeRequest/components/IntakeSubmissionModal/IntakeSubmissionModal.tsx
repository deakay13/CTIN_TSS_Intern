import * as React from "react";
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
    </Modal>
  );
};
