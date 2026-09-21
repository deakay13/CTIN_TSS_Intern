import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import FeatureDropdownField2 from "../FeatureDropdownField2";
import { InlineAlert } from "@core/ui/InlineAlert";
import { parseDateFilter } from "../../helpers/utils";
import { type IProjectFormValues, EMPTY_DRAFT } from "../../viewmodels/useProjectForm";
import { type ISupportCategory } from "../../models/ISupportCategory";
import { MdmLockedRelationField } from "../../ui/MdmLockedRelationField";
import { type IProjectCreationContext } from "../../viewmodels/useProjectForm";
import { ProjectDevicePicker, type IProjectDeviceOption } from "./ProjectDevicePicker";
import { ProjectPoPicker, type IProjectPoOption } from "./ProjectPoPicker";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { ConfirmDialog } from "@core/ui/fields";

export interface IProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingId?: number;
  draft: IProjectFormValues;
  setDraft: React.Dispatch<React.SetStateAction<IProjectFormValues>>;
  customerWarning: string;
  formError?: string;
  vmError?: string;
  isSaving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  isMobile: boolean;
  isTablet: boolean;
  dynamicCategories: readonly ISupportCategory[];
  dynamicDeviceOptions: any[];
  dynamicPoOptions: any[];
  dynamicSlaOptions: any[];
  isSlaOptionsLoading: boolean;
  slaOptionsError?: string;
  onRetrySlaOptions: () => void | Promise<void>;
  loadDeviceOptions?: (keyword: string, selectedIds: readonly string[], nextLink?: string) => Promise<{ options: any[]; nextLink?: string }>;
  creationContext?: IProjectCreationContext;
  requiredDeviceId?: number;
  isConfirmationOpen?: boolean;
  onConfirmSave?: () => void | Promise<void>;
  onCancelConfirmation?: () => void;
}

export const getProjectPrimaryGridColumns = (isMobile: boolean, isTablet: boolean): string =>
  isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)";

export const getProjectDateGridColumns = (isMobile: boolean): string =>
  isMobile ? "1fr" : "repeat(2, 1fr)";

function getFieldError(error: string | undefined, keywords: string[]): string | undefined {
  if (!error || !keywords.some((keyword) => error.includes(keyword))) return undefined;
  return error;
}


export const ProjectFormModal: React.FC<IProjectFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, customerWarning, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, dynamicCategories, dynamicDeviceOptions, dynamicPoOptions,
  dynamicSlaOptions, isSlaOptionsLoading, slaOptionsError, onRetrySlaOptions, loadDeviceOptions, creationContext, requiredDeviceId,
  isConfirmationOpen = false, onConfirmSave, onCancelConfirmation,
}) => {
  const [validationAttempted, setValidationAttempted] = React.useState(false);
  const fieldErrors = {
    code: validationAttempted && !draft.code.trim() ? "Vui lòng nhập Mã dự án." : getFieldError(formError, ["Mã dự án", "Mã Dự án"]),
    name: validationAttempted && !draft.projectName.trim() ? "Vui lòng nhập Tên dự án." : getFieldError(formError, ["Tên dự án", "Tên Dự án"]),
    customer: validationAttempted && !draft.customerName ? "Vui lòng chọn Khách hàng." : getFieldError(formError, ["Khách hàng"]),
    device: getFieldError(formError, ["Thiết bị"]),
    po: getFieldError(formError, ["Đơn hàng", "PO"]),
  };
  const hasInlineErrors = Object.values(fieldErrors).some(Boolean);
  const handleSubmit = (event: React.FormEvent) => {
    setValidationAttempted(true);
    onSubmit(event);
  };

  React.useEffect(() => {
    if (!isOpen) setValidationAttempted(false);
  }, [isOpen]);

  const activeCustomerOptions = React.useMemo(() => {
    return dynamicCategories
      .filter((c) => c.isActive !== false)
      .map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }));
  }, [dynamicCategories]);

  const deviceOptions = React.useMemo<IProjectDeviceOption[]>(() => dynamicDeviceOptions.map((option) => ({
    key: String(option.value),
    text: option.label,
  })), [dynamicDeviceOptions]);

  const poOptions = React.useMemo<IProjectPoOption[]>(() => dynamicPoOptions.map((option) => ({
    key: String(option.value),
    text: option.label,
  })), [dynamicPoOptions]);

  const slaOptions = React.useMemo(() => [
    { value: "", label: "Không sử dụng SLA mặc định" },
    ...dynamicSlaOptions,
  ], [dynamicSlaOptions]);

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingId ? "Cập nhật Dự án" : "Thêm mới Dự án"}
      size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"}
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
      {(vmError || (formError && !hasInlineErrors)) && (
        <div style={{ marginBottom: "16px" }}>
          <InlineAlert type="error" message={formError || vmError || ""} />
        </div>
      )}

      <form id="project-modal-form" onSubmit={handleSubmit}>
        <div data-testid="project-primary-fields" style={{ display: "grid", gridTemplateColumns: getProjectPrimaryGridColumns(isMobile, isTablet), gap: "16px", marginBottom: "16px" }}>
          <CustomTextField label="Mã dự án" required value={draft.code} error={fieldErrors.code} placeholder="VD: PRJ-2026-001" onChange={(val) => setDraft((c) => ({ ...c, code: val }))} disabled={!!editingId} />
          <CustomTextField label="Tên dự án" required value={draft.projectName} error={fieldErrors.name} placeholder="VD: Bảo trì hệ thống 2026" onChange={(val) => setDraft((c) => ({ ...c, projectName: val }))} />
          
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
              error={fieldErrors.customer}
              onChange={(val) => setDraft((c) => ({ ...c, customerName: val || "" }))}
            />
          )}

          <ProjectDevicePicker
            options={deviceOptions}
            value={draft.deviceIds}
            error={fieldErrors.device}
            lockedValues={requiredDeviceId ? [String(requiredDeviceId)] : undefined}
            helperText={requiredDeviceId
              ? creationContext
                ? "Thiết bị được tạo ở bước trước sẽ luôn thuộc Dự án này; bạn có thể chọn thêm thiết bị."
                : "Thiết bị đã chọn sẽ luôn thuộc Dự án này; bạn có thể chọn thêm thiết bị."
              : "Có thể để trống đối với phạm vi license hoặc phần mềm không có số serial."}
            loadOptions={loadDeviceOptions}
            onChange={(val) => setDraft((c) => ({
              ...c,
              deviceIds: val,
              deviceId: val[0] || "",
            }))}
          />
          
          <ProjectPoPicker
            options={poOptions}
            value={draft.poIds}
            error={fieldErrors.po}
            onChange={(val) => setDraft((c) => ({ ...c, poIds: val, poId: val[0] || "" }))}
          />
          
          <div style={{ minWidth: 0 }}>
            <FeatureDropdownField2
              label="SLA mặc định"
              searchable
              placeholder={isSlaOptionsLoading ? "Đang tải SLA..." : "SLA mặc định"}
              value={draft.slaDefinitionId}
              options={slaOptions}
              menuMaxHeight={184}
              disabled={isSlaOptionsLoading || Boolean(slaOptionsError)}
              onChange={(val) => setDraft((c) => ({ ...c, slaDefinitionId: val || "" }))}
            />
            {slaOptionsError && (
              <div style={{ marginTop: "8px" }}>
                <InlineAlert type="error" message={slaOptionsError} />
                <div style={{ marginTop: "8px" }}>
                  <ActionButton
                    variant="ghost"
                    size="small"
                    iconName="Refresh"
                    label="Tải lại SLA"
                    onClick={onRetrySlaOptions}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
        
        <div data-testid="project-date-fields" style={{ display: "grid", gridTemplateColumns: getProjectDateGridColumns(isMobile), gap: "16px", marginBottom: "16px" }}>
          <DateField
            label="Bắt đầu Service"
            value={draft.customerServiceStartAt}
            error={getFieldError(formError, ["Thời hạn Service", "ngày bắt đầu dịch vụ"])}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceStartAt: val }))}
          />
          
          <DateField
            label="Kết thúc Service"
            value={draft.customerServiceEndAt}
            error={getFieldError(formError, ["Thời hạn Service", "ngày kết thúc dịch vụ"])}
            minDate={parseDateFilter(draft.customerServiceStartAt) ? new Date(parseDateFilter(draft.customerServiceStartAt)!.getTime() + 86400000) : undefined}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceEndAt: val }))}
          />

        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px", marginBottom: "16px" }}>
          <div>
            <CustomTextField label="Cảnh báo Khách hàng" value={customerWarning} readOnly />
            <div role="status" aria-live="polite" style={{ color: "#605e5c", fontSize: "12px", marginTop: "4px" }}>
              Tự động tính theo ngày kết thúc dịch vụ.
            </div>
          </div>
        </div>

        <div style={{ marginBottom: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CustomCheckbox
              checked={draft.administrativeIsActive}
              onChange={(_, checked) => setDraft((current) => ({ ...current, administrativeIsActive: !!checked }))}
            />
            <span style={{ fontSize: "14px", fontWeight: 600 }}>
              {draft.administrativeIsActive ? "Dự án đang áp dụng" : "Dự án ngừng áp dụng"}
            </span>
          </div>
          {!draft.administrativeIsActive && (
            <div style={{ fontSize: "12px", color: "#a80000", marginTop: "4px", marginLeft: "28px" }}>
              Dự án ngừng áp dụng sẽ không thể dùng khi tạo hoặc phân loại Ticket.
            </div>
          )}
        </div>
      </form>
    </Modal>
    <ConfirmDialog
      open={isConfirmationOpen}
      title="Xác nhận thay đổi Dự án"
      subText="Thay đổi này có thể ảnh hưởng đến liên kết Ticket. Bạn có chắc chắn muốn tiếp tục?"
      confirmLabel="Xác nhận"
      cancelLabel="Huỷ"
      onConfirm={() => { void onConfirmSave?.(); }}
      onCancel={() => onCancelConfirmation?.()}
    />
    </>
  );
};
