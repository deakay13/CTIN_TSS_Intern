import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import FeatureDropdownField from "../FeatureDropdownField";
import FeatureDropdownFieldWithSearch from "../FeatureDropdownFieldWithSearch";
import { InlineAlert } from "@core/ui/InlineAlert";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { parseDateFilter } from "../../helpers/utils";
import { type IProjectFormValues } from "../../viewmodels/useProjectForm";
import { type ISupportCategory } from "../../models/ISupportCategory";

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
  canActivateProject: boolean;
  regionOptions: any[];
  dynamicCategories: readonly ISupportCategory[];
  dynamicSlaOptions: any[];
  dynamicSupportTeamOptions: any[];
}

export const ProjectFormModal: React.FC<IProjectFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, canActivateProject, regionOptions, dynamicCategories, dynamicSlaOptions, dynamicSupportTeamOptions
}) => {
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
            label={isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Tạo Dự án"}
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
          <CustomTextField label="Tên dự án" value={draft.projectName} placeholder="VD: Bảo trì hạ tầng đài Hà Nội 2026" onChange={(val) => setDraft((c) => ({ ...c, projectName: val }))} />
          
          <FeatureDropdownFieldWithSearch
            label="Khách hàng"
            required
            searchable
            value={draft.customerName}
            options={[{ value: "", label: "Chọn khách hàng..." }, ...dynamicCategories.map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }))]}
            onChange={(val) => setDraft((c) => ({ ...c, customerName: val }))}
          />
          
          <FeatureDropdownField
            label="Khu vực"
            required
            searchable
            value={draft.owningRegion}
            options={[{ value: "", label: "Chọn khu vực..." }, ...regionOptions.slice(1)]}
            onChange={(val) => setDraft((c) => ({ ...c, owningRegion: val as any }))}
          />

          <DateField
            label="Bắt đầu Service"
            required
            value={draft.customerServiceStartAt}
            minDate={editingId ? undefined : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceStartAt: val }))}
          />
          
          <DateField
            label="Kết thúc Service"
            required
            value={draft.customerServiceEndAt}
            minDate={parseDateFilter(draft.customerServiceStartAt) ? new Date(parseDateFilter(draft.customerServiceStartAt)!.getTime() + 86400000) : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceEndAt: val }))}
          />

          <FeatureDropdownField
            label="Quy định SLA"
            required={!editingId}
            searchable
            value={draft.slaPolicy}
            options={[{ value: "", label: "Chọn loại SLA..." }, ...dynamicSlaOptions]}
            onChange={(val) => setDraft((c) => ({ ...c, slaPolicy: val }))}
          />

          <FeatureDropdownField
            label="Nhóm hỗ trợ"
            required={!editingId}
            searchable
            value={draft.supportTeam}
            options={[{ value: "", label: "Chọn nhóm hỗ trợ..." }, ...dynamicSupportTeamOptions]}
            onChange={(val) => setDraft((c) => ({ ...c, supportTeam: val }))}
          />
        </div>

        {canActivateProject && (
          <div style={{ marginTop: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <CustomCheckbox
                checked={draft.isActive}
                onChange={(_, checked) => setDraft((c) => ({ ...c, isActive: !!checked }))}
              />
              <span style={{ fontSize: "14px", fontWeight: 600 }}>{draft.isActive ? "Dự án đang Áp dụng" : "Dự án Ngưng áp dụng"}</span>
            </div>
            {!draft.isActive && (
              <div style={{ fontSize: "12px", color: "#a80000", marginTop: "4px", marginLeft: "28px" }}>
                Khi ngưng áp dụng, các ticket sẽ không thể chọn dự án này nữa.
              </div>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
};
