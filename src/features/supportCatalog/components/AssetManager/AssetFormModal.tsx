import * as React from "react";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField2 from "../FeatureDropdownField2";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type IAssetFormValues, EMPTY_DRAFT } from "../../viewmodels/useAssetForm";
import { type AssetStatus } from "../../models/IAsset";
import { type IAssetCreationContext } from "../../viewmodels/useAssetForm";
import { ConfirmDialog } from "@core/ui/fields";
import { DeviceSupportPeriodEditor } from "./DeviceSupportPeriodEditor";
import type { useDeviceSupportPeriods } from "../../viewmodels/useDeviceSupportPeriods";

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
  supportPeriodsVM?: ReturnType<typeof useDeviceSupportPeriods>;
  projectsError?: string;
  onRetryProjects?: () => void;
  vendorsError?: string;
  isVendorsLoading?: boolean;
  onRetryVendors?: () => void;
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
  supportPeriodsVM, projectsError, onRetryProjects,
  vendorsError, isVendorsLoading, onRetryVendors,
}) => {
  const [validationAttempted, setValidationAttempted] = React.useState(false);
  const fieldErrors = {
    name: validationAttempted && !draft.assetName.trim() ? "Vui lòng nhập Tên thiết bị." : getFieldError(formError, ["Tên thiết bị"]),
    vendor: validationAttempted && !draft.vendorId ? "Vui lòng chọn Nhà cung cấp." : getFieldError(formError, ["Nhà cung cấp"]),
    partNumber: validationAttempted && !draft.partNumber.trim() ? "Vui lòng nhập Part Number." : getFieldError(formError, ["Part Number"]),
    serialNumber: validationAttempted && !draft.serialNumber.trim() ? "Vui lòng nhập Serial Number." : getFieldError(formError, ["Serial"]),
  };
  const hasInlineErrors = Object.values(fieldErrors).some(Boolean);
  const handleSubmit = (event: React.FormEvent) => {
    setValidationAttempted(true);
    onSubmit(event);
  };
  const canSkipDevice = !editingId && Boolean(creationContext && onSkipDevice);
  const busy = isSaving || Boolean(supportPeriodsVM?.saving);

  React.useEffect(() => {
    if (!isOpen) setValidationAttempted(false);
  }, [isOpen]);

  return (
    <>
    <SidePanel
      isOpen={isOpen}
      onClose={() => { if (!busy) onClose(); }}
      title={editingId ? "Cập nhật thông tin thiết bị" : "Thêm thiết bị mới"}
      width={isTablet ? "wide" : "extra-wide"}
      headerIcon={editingId ? "Edit" : "Add"}
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
          {!editingId && (
            <ActionButton
              variant="ghost"
              iconName="Clear"
              label="Huỷ"
              disabled={busy}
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
              disabled={busy}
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
            disabled={busy || isVendorsLoading || Boolean(vendorsError) || Boolean(supportPeriodsVM?.loading)}
            buttonType="submit"
            onClick={() => {
              const form = document.getElementById("asset-catalog-modal-form") as HTMLFormElement;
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

      {isVendorsLoading && <div role="status">Đang tải Nhà cung cấp...</div>}
      {vendorsError && <div><InlineAlert type="error" message={vendorsError} /><ActionButton label="Tải lại Nhà cung cấp" iconName="Refresh" variant="ghost" onClick={onRetryVendors} /></div>}
      {!isVendorsLoading && !vendorsError && vendorFormOptions.length === 0 && <InlineAlert type="info" message="Chưa có Nhà cung cấp đang hoạt động để chọn." />}
      <form id="asset-catalog-modal-form" onSubmit={(event) => { event.preventDefault(); if (!busy && !isVendorsLoading && !vendorsError) handleSubmit(event); }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: getAssetPrimaryGridColumns(isMobile, isTablet),
            gap: "16px",
            marginBottom: "16px",
          }}
        >
          <CustomTextField label="Tên Thiết bị" required value={draft.assetName} error={fieldErrors.name} placeholder="VD: Switch Cisco Catalyst 9300" onChange={(val) => setDraft((curr) => ({ ...curr, assetName: val }))} />



          <DropdownField2 label="Nhà cung cấp" required error={fieldErrors.vendor} searchable placeholder="Chọn Nhà cung cấp..." value={draft.vendorId ? String(draft.vendorId) : ""} options={vendorFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, vendorId: Number(val) || undefined, vendorName: vendorFormOptions.find(option => option.value === val)?.vendorName || "" }))} />
          <CustomTextField label="Part Number" required value={draft.partNumber} error={fieldErrors.partNumber} placeholder="VD: C9300-48U-A" onChange={(val) => setDraft((curr) => ({ ...curr, partNumber: val }))} />
          <CustomTextField label="Serial Number" required value={draft.serialNumber} error={fieldErrors.serialNumber} placeholder="VD: FOC2438L0AA" onChange={(val) => setDraft((curr) => ({ ...curr, serialNumber: val }))} />
          <DropdownField2 label="Trạng thái" className="required-dropdown" placeholder="Chọn Trạng thái..." value={draft.status} options={statusFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, status: val as AssetStatus }))} />
          <CustomTextField label="Vị trí lắp đặt" value={draft.installationLocation} placeholder="VD: Tủ rack A1, Tầng 3" onChange={(val) => setDraft((curr) => ({ ...curr, installationLocation: val }))} />
        </div>
        {supportPeriodsVM && <DeviceSupportPeriodEditor vm={supportPeriodsVM} deviceId={editingId} projectOptions={projectFormOptions}
          columns={getAssetPrimaryGridColumns(isMobile, isTablet)} disabled={busy} projectsError={projectsError} onRetryProjects={onRetryProjects} />}
      </form>
    </SidePanel>
    <ConfirmDialog
      open={isConfirmationOpen}
      title="Xác nhận cập nhật thiết bị"
      subText="Thay đổi trạng thái hoặc thời hạn hỗ trợ có thể ảnh hưởng đến Ticket và cảnh báo của thiết bị. Bạn muốn lưu thay đổi?"
      confirmLabel="Xác nhận"
      cancelLabel="Huỷ"
      onConfirm={() => { void onConfirmSave?.(); }}
      onCancel={() => onCancelConfirmation?.()}
    />
    </>
  );
};
