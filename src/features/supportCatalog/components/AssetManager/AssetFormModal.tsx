import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import DropdownField2 from "../FeatureDropdownField2";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type IAssetFormValues, EMPTY_DRAFT } from "../../viewmodels/useAssetForm";
import { type AssetStatus } from "../../models/IAsset";
import { type IAssetCreationContext } from "../../viewmodels/useAssetForm";
import { MdmLockedRelationField } from "../../ui/MdmLockedRelationField";
import { ConfirmDialog } from "@core/ui/fields";

const parseDateFilter = (val?: string): Date | null => {
  if (!val || !val.trim()) return null;
  if (val.includes("/")) {
    const parts = val.split("/").map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return new Date(parts[2], parts[1] - 1, parts[0]);
    }
  }
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
};

export interface IAssetFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingId?: number;
  draft: IAssetFormValues;
  setDraft: React.Dispatch<React.SetStateAction<IAssetFormValues>>;
  formError?: string;
  vmError?: string;
  isSaving: boolean;
  onSubmit: (e?: React.FormEvent) => void;
  isMobile: boolean;
  isTablet: boolean;
  projectFormOptions: any[];
  vendorFormOptions: any[];
  statusFormOptions: any[];
  creationContext?: IAssetCreationContext;
  onSkipDevice?: () => void;
  isConfirmationOpen?: boolean;
  onConfirmSave?: () => void | Promise<void>;
  onCancelConfirmation?: () => void;
}

export const getAssetPrimaryGridColumns = (isMobile: boolean, isTablet: boolean): string =>
  isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)";

function getFieldError(error: string | undefined, keywords: string[]): string | undefined {
  if (!error || !keywords.some((keyword) => error.includes(keyword))) return undefined;
  return error;
}

export const AssetFormModal: React.FC<IAssetFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, projectFormOptions, vendorFormOptions, statusFormOptions, creationContext, onSkipDevice,
  isConfirmationOpen = false, onConfirmSave, onCancelConfirmation,
}) => {
  const [validationAttempted, setValidationAttempted] = React.useState(false);
  const fieldErrors = {
    code: validationAttempted && !draft.assetCode.trim() ? "Vui lòng nhập Mã thiết bị." : getFieldError(formError, ["Mã thiết bị"]),
    name: validationAttempted && !draft.assetName.trim() ? "Vui lòng nhập Tên thiết bị." : getFieldError(formError, ["Tên thiết bị"]),
    vendor: validationAttempted && !draft.vendorName ? "Vui lòng chọn Hãng sản xuất." : getFieldError(formError, ["Hãng sản xuất"]),
    partNumber: validationAttempted && !draft.partNumber.trim() ? "Vui lòng nhập Part Number." : getFieldError(formError, ["Part Number"]),
    serialNumber: validationAttempted && !draft.serialNumber.trim() ? "Vui lòng nhập Serial Number." : getFieldError(formError, ["Serial"]),
  };
  const hasInlineErrors = Object.values(fieldErrors).some(Boolean);
  const handleSubmit = (event: React.FormEvent) => {
    setValidationAttempted(true);
    onSubmit(event);
  };
  const canSkipDevice = !editingId && Boolean(creationContext && onSkipDevice);

  React.useEffect(() => {
    if (!isOpen) setValidationAttempted(false);
  }, [isOpen]);

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingId ? "Cập nhật thông tin thiết bị" : "Thêm thiết bị mới"}
      size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"}
      headerIcon={editingId ? "Edit" : "Add"}
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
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
          {canSkipDevice && (
            <ActionButton
              variant="ghost"
              iconName="Forward"
              label="Bỏ qua thiết bị"
              disabled={isSaving}
              onClick={() => {
                setDraft(EMPTY_DRAFT);
                onSkipDevice!();
              }}
            />
          )}
          <ActionButton
            variant="full"
            iconName="Save"
            label={isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Tạo thiết bị"}
            disabled={isSaving}
            buttonType="submit"
            onClick={() => {
              const form = document.getElementById("asset-catalog-modal-form") as HTMLFormElement;
              if (form) form.requestSubmit();
            }}
          />
        </div>
      }
    >
      {(vmError || (formError && !hasInlineErrors)) && (
        <div style={{ marginBottom: "16px" }}>
          <InlineAlert type="error" message={formError || vmError || ""} />
        </div>
      )}

      <form id="asset-catalog-modal-form" onSubmit={(event) => { event.preventDefault(); handleSubmit(event); }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: getAssetPrimaryGridColumns(isMobile, isTablet),
            gap: "16px",
            marginBottom: "16px",
          }}
        >
          <CustomTextField label="Mã Thiết bị" required value={draft.assetCode} error={fieldErrors.code} placeholder="VD: ASSET-2026-001" onChange={(val) => setDraft((curr) => ({ ...curr, assetCode: val }))} />
          <CustomTextField label="Tên Thiết bị" required value={draft.assetName} error={fieldErrors.name} placeholder="VD: Switch Cisco Catalyst 9300" onChange={(val) => setDraft((curr) => ({ ...curr, assetName: val }))} />



          <DropdownField2 label="Hãng" className="required-dropdown" error={fieldErrors.vendor} searchable placeholder="Chọn Hãng sản xuất..." value={draft.vendorName} options={vendorFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, vendorName: val }))} />
          <CustomTextField label="Part Number" required value={draft.partNumber} error={fieldErrors.partNumber} placeholder="VD: C9300-48U-A" onChange={(val) => setDraft((curr) => ({ ...curr, partNumber: val }))} />
          <CustomTextField label="Serial Number" required value={draft.serialNumber} error={fieldErrors.serialNumber} placeholder="VD: FOC2438L0AA" onChange={(val) => setDraft((curr) => ({ ...curr, serialNumber: val }))} />
          <DateField label="Bắt đầu hỗ trợ" value={draft.warrantyStartAt} error={getFieldError(formError, ["Ngày hỗ trợ"])} minDate={editingId ? undefined : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())} onChange={(val) => setDraft((curr) => ({ ...curr, warrantyStartAt: val }))} />
          <DateField label="Kết thúc hỗ trợ" value={draft.warrantyEndAt} error={getFieldError(formError, ["Ngày hỗ trợ"])} minDate={parseDateFilter(draft.warrantyStartAt) ? new Date(parseDateFilter(draft.warrantyStartAt)!.getTime() + 86400000) : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())} onChange={(val) => setDraft((curr) => ({ ...curr, warrantyEndAt: val }))} />
          <DropdownField2 label="Trạng thái" className="required-dropdown" placeholder="Chọn Trạng thái..." value={draft.status} options={statusFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, status: val as AssetStatus }))} />
          <CustomTextField label="Vị trí lắp đặt" value={draft.installationLocation} placeholder="VD: Tủ rack A1, Tầng 3" onChange={(val) => setDraft((curr) => ({ ...curr, installationLocation: val }))} />
        </div>
      </form>
    </Modal>
    <ConfirmDialog
      open={isConfirmationOpen}
      title="Xác nhận đổi trạng thái Thiết bị"
      subText="Đổi trạng thái Thiết bị có thể ảnh hưởng đến Ticket đang mở. Bạn có chắc chắn muốn tiếp tục?"
      confirmLabel="Xác nhận"
      cancelLabel="Huỷ"
      onConfirm={() => { void onConfirmSave?.(); }}
      onCancel={() => onCancelConfirmation?.()}
    />
    </>
  );
};
