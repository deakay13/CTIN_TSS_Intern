import * as React from "react";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import FeatureDropdownField from "../FeatureDropdownField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { ConfirmDialog } from "@core/ui/fields";
import { type ICategoryFormValues, EMPTY_DRAFT } from "../../viewmodels/useCategoryForm";

export interface ICategoryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingId?: number;
  draft: ICategoryFormValues;
  setDraft: React.Dispatch<React.SetStateAction<ICategoryFormValues>>;
  formError?: string;
  vmError?: string;
  isSaving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  isMobile: boolean;
  isTablet: boolean;
  regionFormOptions: any[];
  serviceGroupFormOptions: any[];
  isConfirmationOpen?: boolean;
  onConfirmSave?: () => void | Promise<void>;
  onCancelConfirmation?: () => void;
}

function getFieldError(error: string | undefined, keywords: string[]): string | undefined {
  if (!error || !keywords.some((keyword) => error.includes(keyword))) return undefined;
  return error;
}

export const CategoryFormModal: React.FC<ICategoryFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, regionFormOptions, serviceGroupFormOptions,
  isConfirmationOpen = false, onConfirmSave, onCancelConfirmation,
}) => {
  const [validationAttempted, setValidationAttempted] = React.useState(false);
  const fieldErrors = {
    code: validationAttempted && !draft.code.trim() ? "Vui lòng nhập Mã khách hàng." : getFieldError(formError, ["Mã khách hàng"]),
    name: validationAttempted && !draft.name.trim() ? "Vui lòng nhập Tên khách hàng." : getFieldError(formError, ["Tên khách hàng"]),
    region: validationAttempted && !draft.region ? "Vui lòng chọn Khu vực." : getFieldError(formError, ["Khu vực"]),
    serviceGroup: validationAttempted && !draft.serviceGroup ? "Vui lòng chọn Nhóm dịch vụ." : getFieldError(formError, ["Nhóm dịch vụ"]),
    email: getFieldError(formError, ["Email"]),
  };
  const hasInlineErrors = Object.values(fieldErrors).some(Boolean);
  const handleSubmit = (event: React.FormEvent) => {
    setValidationAttempted(true);
    onSubmit(event);
  };

  React.useEffect(() => {
    if (!isOpen) setValidationAttempted(false);
  }, [isOpen]);

  return (
    <>
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title={editingId ? "Cập nhật thông tin khách hàng" : "Thêm khách hàng mới"}
      width={isTablet ? "wide" : "extra-wide"}
      headerIcon={editingId ? "Edit" : "Add"}
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
          {!editingId && (
            <ActionButton
              variant="ghost"
              iconName="Clear"
              label="Huỷ"
              onClick={() => {
                setDraft(EMPTY_DRAFT);
                onClose();
              }}
            />
          )}
          <ActionButton
            variant="full"
            iconName="Save"
            label={isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Tạo khách hàng"}
            disabled={isSaving}
            buttonType="submit"
            onClick={() => {
              const form = document.getElementById("support-category-modal-form") as HTMLFormElement;
              if (form) form.requestSubmit();
            }}
          />
        </div>
      }
    >
      {(vmError || formError || hasInlineErrors) && (
        <div style={{ marginBottom: "16px" }}>
          <InlineAlert type="error" message={formError || vmError || "Vui lòng kiểm tra các trường bắt buộc."} />
        </div>
      )}

      <form id="support-category-modal-form" onSubmit={handleSubmit}>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: "16px", marginBottom: "16px" }}>
          <CustomTextField label="Mã Khách hàng" required value={draft.code} error={fieldErrors.code} placeholder="VD: KH-VNPT-01" onChange={(val) => setDraft((curr) => ({ ...curr, code: val }))} disabled={!!editingId} />
          <CustomTextField label="Tên Khách hàng" required value={draft.name} error={fieldErrors.name} placeholder="VD: VNPT Hà Nội" onChange={(val) => setDraft((curr) => ({ ...curr, name: val }))} />
          <CustomTextField label="Số điện thoại" value={draft.phone} placeholder="Nhập số điện thoại liên hệ..." onChange={(val) => setDraft((curr) => ({ ...curr, phone: val }))} />
          <CustomTextField label="Email" value={draft.email} error={fieldErrors.email} placeholder="Không bắt buộc" onChange={(val) => setDraft((curr) => ({ ...curr, email: val }))} />
          <FeatureDropdownField label="Khu vực" required searchable value={draft.region} error={fieldErrors.region} options={regionFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, region: val }))} />
          <FeatureDropdownField label="Nhóm dịch vụ" required searchable error={fieldErrors.serviceGroup} value={draft.serviceGroup} options={serviceGroupFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, serviceGroup: val }))} />
        </div>

        <div style={{ marginTop: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CustomCheckbox checked={draft.isActive} onChange={(_, checked) => setDraft((curr) => ({ ...curr, isActive: !!checked }))} />
            <span style={{ fontSize: "14px", fontWeight: 600 }}>{draft.isActive ? "Khách hàng đang hoạt động" : "Khách hàng không hoạt động"}</span>
          </div>
          {!draft.isActive && (
            <div style={{ fontSize: "12px", color: "#a80000", marginTop: "4px", marginLeft: "28px" }}>
              Lưu ý: Khách hàng không hoạt động sẽ không hiển thị khi tạo Dự án mới.
            </div>
          )}
        </div>
      </form>
    </SidePanel>
    <ConfirmDialog
      open={isConfirmationOpen}
      title="Xác nhận ngừng áp dụng Khách hàng"
      subText="Ngừng áp dụng Khách hàng có thể ảnh hưởng đến Dự án và Ticket đang mở. Bạn có chắc chắn muốn tiếp tục?"
      confirmLabel="Xác nhận"
      cancelLabel="Huỷ"
      onConfirm={() => { void onConfirmSave?.(); }}
      onCancel={() => onCancelConfirmation?.()}
    />
    </>
  );
};
