import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import FeatureDropdownField2 from "../FeatureDropdownField2";
import { InlineAlert } from "@core/ui/InlineAlert";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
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
  canActivateProject: boolean;
  regionOptions: any[];
  dynamicCategories: readonly ISupportCategory[];
  dynamicSlaOptions: any[];
  dynamicSupportTeamOptions: any[];
  creationContext?: IProjectCreationContext;
}

export const ProjectFormModal: React.FC<IProjectFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, canActivateProject, regionOptions, dynamicCategories, dynamicSlaOptions, dynamicSupportTeamOptions, creationContext
}) => {
  // Requirement 1: Filter active customers only
  const activeCustomerOptions = React.useMemo(() => {
    return dynamicCategories
      .filter((c) => c.isActive !== false)
      .map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }));
  }, [dynamicCategories]);

  // Requirement: Must meet 3 conditions to activate project
  const isCustomerValid = !!draft.customerName;
  const isSlaValid = !!draft.slaPolicy;
  const isSupportTeamValid = !!draft.supportTeam;
  const meet3ActivationConditions = isCustomerValid && isSlaValid && isSupportTeamValid;

  // Auto uncheck if 3 conditions are not met
  React.useEffect(() => {
    if (!meet3ActivationConditions && draft.isActive) {
      setDraft((c) => ({ ...c, isActive: false }));
    }
  }, [meet3ActivationConditions, draft.isActive, setDraft]);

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
            label="Khu vực"
            required
            searchable
            placeholder="Chọn khu vực..."
            value={draft.owningRegion}
            options={regionOptions.slice(1)}
            onChange={(val) => setDraft((c) => ({ ...c, owningRegion: (val || "") as any }))}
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

          <FeatureDropdownField2
            label="Quy định SLA"
            required={draft.isActive}
            searchable
            placeholder="Chọn loại SLA..."
            value={draft.slaPolicy}
            options={dynamicSlaOptions}
            onChange={(val) => setDraft((c) => ({ ...c, slaPolicy: val || "" }))}
          />

          <FeatureDropdownField2
            label="Nhóm hỗ trợ"
            required={draft.isActive}
            searchable
            placeholder="Chọn nhóm hỗ trợ..."
            value={draft.supportTeam}
            options={dynamicSupportTeamOptions}
            onChange={(val) => setDraft((c) => ({ ...c, supportTeam: val || "" }))}
          />
        </div>

        {canActivateProject && (
          <div style={{ marginTop: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <CustomCheckbox
                disabled={!meet3ActivationConditions}
                checked={meet3ActivationConditions && draft.isActive}
                onChange={(_, checked) => {
                  if (meet3ActivationConditions) {
                    setDraft((c) => ({ ...c, isActive: !!checked }));
                  }
                }}
              />
              <span style={{ fontSize: "14px", fontWeight: 600, color: meet3ActivationConditions ? "#323130" : "#a19f9d" }}>
                Kích hoạt dự án
              </span>
            </div>
            
            {!meet3ActivationConditions ? (
              <div style={{ fontSize: "12px", color: "#a80000", marginTop: "4px", marginLeft: "28px" }}>
                Cần thỏa mãn đủ 3 điều kiện để kích hoạt: Khách hàng (đang hoạt động), Quy định SLA (đã ban hành) và Nhóm hỗ trợ (đang hoạt động).
              </div>
            ) : draft.isActive ? (
              <div style={{ fontSize: "12px", color: "#107c41", marginTop: "4px", marginLeft: "28px" }}>
                Dự án đã đạt đủ 3 điều kiện và đang ở trạng thái Áp dụng (cho phép tiếp nhận ticket và yêu cầu).
              </div>
            ) : (
              <div style={{ fontSize: "12px", color: "#605e5c", marginTop: "4px", marginLeft: "28px" }}>
                Đã đủ 3 điều kiện. Tích chọn để kích hoạt dự án vào trạng thái Áp dụng.
              </div>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
};
