import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import FeatureDropdownField2 from "../FeatureDropdownField2";
import { InlineAlert } from "@core/ui/InlineAlert";
import { parseDateFilter } from "../../helpers/utils";
import { type IProjectFormValues } from "../../viewmodels/useProjectForm";
import { type ISupportCategory } from "../../models/ISupportCategory";
import { MdmLockedRelationField } from "../../ui/MdmLockedRelationField";
import { type IProjectCreationContext } from "../../viewmodels/useProjectForm";

export interface IProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingId?: number;
  draft: IProjectFormValues;
  setDraft: React.Dispatch<React.SetStateAction<IProjectFormValues>>;
  formError?: string;
  vmError?: string;
  isSaving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  isMobile: boolean;
  isTablet: boolean;
  dynamicCategories: readonly ISupportCategory[];
  dynamicDeviceOptions: any[];
  dynamicPoOptions: any[];
  dynamicVendorOptions: any[];
  creationContext?: IProjectCreationContext;
}

export const ProjectFormModal: React.FC<IProjectFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, dynamicCategories, dynamicDeviceOptions, dynamicPoOptions, dynamicVendorOptions, creationContext
}) => {
  const activeCustomerOptions = React.useMemo(() => {
    return dynamicCategories
      .filter((c) => c.isActive !== false)
      .map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }));
  }, [dynamicCategories]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingId ? "Cập nhật Dự án" : "Thêm mới Dự án"}
      size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"}
      headerIcon={editingId ? "Edit" : "Add"}
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
          <ActionButton
            variant="full"
            iconName="Save"
            label={isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Lưu Dự án"}
            disabled={isSaving}
            buttonType="submit"
            onClick={() => {
              const form = document.getElementById("project-modal-form") as HTMLFormElement;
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

      <form id="project-modal-form" onSubmit={onSubmit}>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)", gap: "16px", marginBottom: "16px" }}>
          <CustomTextField label="Mã dự án" required value={draft.code} placeholder="VD: PRJ-2026-001" onChange={(val) => setDraft((c) => ({ ...c, code: val }))} disabled={!!editingId} />
          <CustomTextField label="Tên dự án" value={draft.projectName} placeholder="VD: Bảo trì hệ thống 2026" onChange={(val) => setDraft((c) => ({ ...c, projectName: val }))} />
          
          {creationContext ? (
            <MdmLockedRelationField
              label="Khách hàng"
              value={`${creationContext.customerCode} - ${creationContext.customerName}`}
            />
          ) : (
            <FeatureDropdownField2
              label="Khách hàng"
              required
              searchable
              placeholder="Chọn khách hàng..."
              value={draft.customerName}
              options={activeCustomerOptions}
              onChange={(val) => setDraft((c) => ({ ...c, customerName: val || "" }))}
            />
          )}

          <FeatureDropdownField2
            label="Thiết bị"
            searchable
            placeholder="Chọn thiết bị..."
            value={draft.deviceId}
            options={dynamicDeviceOptions}
            onChange={(val) => setDraft((c) => ({ ...c, deviceId: val || "" }))}
          />
          
          <FeatureDropdownField2
            label="Đơn hàng (PO)"
            searchable
            placeholder="Chọn PO..."
            value={draft.poId}
            options={dynamicPoOptions}
            onChange={(val) => setDraft((c) => ({ ...c, poId: val || "" }))}
          />
          
          <FeatureDropdownField2
            label="Vendor"
            searchable
            placeholder="Chọn Vendor..."
            value={draft.vendorId}
            options={dynamicVendorOptions}
            onChange={(val) => setDraft((c) => ({ ...c, vendorId: val || "" }))}
          />
        </div>
        
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: "16px", marginBottom: "16px" }}>
          <DateField
            label="Bắt đầu Service"
            value={draft.customerServiceStartAt}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceStartAt: val }))}
          />
          
          <DateField
            label="Kết thúc Service"
            value={draft.customerServiceEndAt}
            minDate={parseDateFilter(draft.customerServiceStartAt) ? new Date(parseDateFilter(draft.customerServiceStartAt)!.getTime() + 86400000) : undefined}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceEndAt: val }))}
          />

          <DateField
            label="Bắt đầu Cung cấp"
            value={draft.vendorServiceStartAt}
            onChange={(val) => setDraft((c) => ({ ...c, vendorServiceStartAt: val }))}
          />
          
          <DateField
            label="Kết thúc Cung cấp"
            value={draft.vendorServiceEndAt}
            minDate={parseDateFilter(draft.vendorServiceStartAt) ? new Date(parseDateFilter(draft.vendorServiceStartAt)!.getTime() + 86400000) : undefined}
            onChange={(val) => setDraft((c) => ({ ...c, vendorServiceEndAt: val }))}
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px", marginBottom: "16px" }}>
          <CustomTextField label="Cảnh báo Khách hàng" value={draft.customerWarning} onChange={(val) => setDraft((c) => ({ ...c, customerWarning: val }))} />
          <CustomTextField label="Cảnh báo Vendor" value={draft.vendorWarning} onChange={(val) => setDraft((c) => ({ ...c, vendorWarning: val }))} />
        </div>
      </form>
    </Modal>
  );
};
