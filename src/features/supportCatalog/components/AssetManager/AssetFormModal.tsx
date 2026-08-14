import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import DropdownField2 from "../FeatureDropdownField2";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type IAssetFormValues } from "../../viewmodels/useAssetForm";
import { type AssetStatus } from "../../models/IAsset";
import { type IAssetCreationContext } from "../../viewmodels/useAssetForm";
import { MdmLockedRelationField } from "../../ui/MdmLockedRelationField";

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
  typeFormOptions: any[];
  techGroupFormOptions: any[];
  vendorFormOptions: any[];
  statusFormOptions: any[];
  creationContext?: IAssetCreationContext;
}

export const AssetFormModal: React.FC<IAssetFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, projectFormOptions, typeFormOptions, techGroupFormOptions, vendorFormOptions, statusFormOptions, creationContext
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingId ? "Cập nhật thông tin thiết bị" : "Thêm thiết bị mới"}
      size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"}
      headerIcon={editingId ? "Edit" : "Add"}
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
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
      {(formError || vmError) && (
        <div style={{ marginBottom: "16px" }}>
          <InlineAlert type="error" message={formError || vmError || ""} />
        </div>
      )}

      <form id="asset-catalog-modal-form" onSubmit={(event) => { event.preventDefault(); onSubmit(event); }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)",
            gap: "16px",
            marginBottom: "16px",
          }}
        >
          <CustomTextField label="Mã Thiết bị" required value={draft.assetCode} placeholder="VD: ASSET-2026-001" onChange={(val) => setDraft((curr) => ({ ...curr, assetCode: val }))} />
          <CustomTextField label="Tên Thiết bị" required value={draft.assetName} placeholder="VD: Switch Cisco Catalyst 9300" onChange={(val) => setDraft((curr) => ({ ...curr, assetName: val }))} />
          {creationContext ? (
            <MdmLockedRelationField
              label="Dự án"
              value={`${creationContext.projectCode}${creationContext.projectName ? ` - ${creationContext.projectName}` : ""}`}
            />
          ) : (
            <DropdownField2 label="Dự án" className="required-dropdown" searchable placeholder="Chọn Dự án..." value={String(draft.supportProjectId)} options={projectFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, supportProjectId: val ? Number(val) : "" }))} />
          )}
          <DropdownField2 label="Loại" className="required-dropdown" searchable placeholder="Chọn Loại thiết bị..." value={draft.assetType} options={typeFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, assetType: val }))} />
          <DropdownField2 label="Nhóm công nghệ" searchable placeholder="Chọn Nhóm công nghệ..." value={draft.techGroup} options={techGroupFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, techGroup: val }))} />
          <DropdownField2 label="Hãng" className="required-dropdown" searchable placeholder="Chọn Hãng sản xuất..." value={draft.vendorName} options={vendorFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, vendorName: val }))} />
          <CustomTextField label="Part Number" required value={draft.partNumber} placeholder="VD: C9300-48U-A" onChange={(val) => setDraft((curr) => ({ ...curr, partNumber: val }))} />
          <CustomTextField label="Serial Number" required value={draft.serialNumber} placeholder="VD: FOC2438L0AA" onChange={(val) => setDraft((curr) => ({ ...curr, serialNumber: val }))} />
          <CustomTextField label="Vị trí thiết bị" value={draft.installationLocation} placeholder="VD: Đột đài Hà Nội - RACK 02" onChange={(val) => setDraft((curr) => ({ ...curr, installationLocation: val }))} />
          <DateField label="Ngày bắt đầu bảo hành" value={draft.warrantyStartAt} minDate={editingId ? undefined : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())} onChange={(val) => setDraft((curr) => ({ ...curr, warrantyStartAt: val }))} />
          <DateField label="Ngày hết hạn bảo hành" value={draft.warrantyEndAt} minDate={parseDateFilter(draft.warrantyStartAt) ? new Date(parseDateFilter(draft.warrantyStartAt)!.getTime() + 86400000) : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())} onChange={(val) => setDraft((curr) => ({ ...curr, warrantyEndAt: val }))} />
          <DropdownField2 label="Trạng thái" className="required-dropdown" placeholder="Chọn Trạng thái..." value={draft.status} options={statusFormOptions} onChange={(val) => setDraft((curr) => ({ ...curr, status: val as AssetStatus }))} />
        </div>
      </form>
    </Modal>
  );
};
