import * as React from "react";
import { Checkbox, TextField } from "@fluentui/react";

import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { ITicketCommandErrorContext, TicketScopeResolutionState, TicketScopeStatus } from "../../contracts/ITicketContracts";
import { TicketDevicePicker, type ITicketDeviceOptionPage } from "./TicketDevicePicker";
import { TicketSerialPicker } from "./TicketSerialPicker";
import { TicketScopeOverrideAlert } from "./TicketScopeOverrideAlert";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketCustomerOption { id: number; label: string; code?: string; region?: string; }
export interface ITicketScopeProjectOption {
  id: number;
  label: string;
  code?: string;
  customerId?: number;
  region?: string;
  isActive?: boolean;
}
export interface ITicketDeviceOption {
  id: number;
  label: string;
  serial?: string;
  serialNumber?: string;
  supportProjectId?: number;
}

export interface ITicketScopeValues {
  customerId?: number;
  supportProjectId?: number;
  projectId?: number;
  deviceId?: number;
  serial: string;
  isOverride?: boolean;
  overrideReason?: string;
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
  reportedProjectId?: number;
  reportedProjectText?: string;
  reportedCustomerId?: number;
  serialSource?: string;
  customerProvidedConfirmed?: boolean;
  scopeVerificationNote?: string;
  scopeCorrectionConfirmed?: boolean;
}

export interface ITicketScopeError {
  readonly message: string;
  readonly context?: ITicketCommandErrorContext;
}

export type TicketScopeField = keyof ITicketScopeValues;

export interface ITicketScopeFieldsProps {
  values: ITicketScopeValues;
  errors: Partial<Record<TicketScopeField, string>>;
  customers: readonly ITicketCustomerOption[];
  projects: readonly ITicketScopeProjectOption[];
  devices: readonly ITicketDeviceOption[];
  disabled?: boolean;
  isLoadingProjects?: boolean;
  isLoadingDevices?: boolean;
  canOverrideScope?: boolean;
  scopeError?: ITicketScopeError;
  serialLookupStatus?: "idle" | "checking" | "found" | "notFound" | "error";
  serialLookupMessage?: string;
  serialProjectIds?: readonly number[];
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
  loadSerialOptions?(keyword: string): Promise<readonly ITicketDeviceOption[]>;
  loadDeviceOptions?(keyword: string, nextLink?: string): Promise<ITicketDeviceOptionPage>;
  onCheckSerial(serialNumber?: string): void;
  onDeviceSelected?(option: ITicketDeviceOption): void;
  onChange(field: TicketScopeField, value: number | string | boolean | undefined): void;
}

export const TicketScopeFields: React.FC<ITicketScopeFieldsProps> = ({
  values,
  errors,
  customers,
  projects,
  devices,
  disabled = false,
  isLoadingProjects = false,
  isLoadingDevices = false,
  canOverrideScope = false,
  scopeError,
  serialLookupStatus = "idle",
  serialLookupMessage,
  serialProjectIds = [],
  scopeStatus,
  scopeResolutionState,
  loadSerialOptions,
  loadDeviceOptions,
  onCheckSerial,
  onDeviceSelected,
  onChange,
}) => {
  const visibleProjects = React.useMemo(
    () => projects.filter((project) => serialProjectIds.length > 0
      ? serialProjectIds.includes(project.id)
      : values.customerId === undefined
        || project.customerId === undefined
        || project.customerId === values.customerId
        // Keep a selected Project visible while the user reviews a Customer
        // mismatch during scope correction.  The server-side master-data
        // policy remains authoritative and will reject an invalid pair.
        || project.id === (values.supportProjectId ?? values.projectId)),
    [projects, serialProjectIds, values.customerId, values.projectId, values.supportProjectId],
  );
  const visibleDevices = React.useMemo(
    () => devices.filter((device) => values.supportProjectId === undefined || device.supportProjectId === undefined || device.supportProjectId === values.supportProjectId),
    [devices, values.supportProjectId],
  );

  const selectedProject = React.useMemo(
    () => projects.find((p) => p.id === (values.supportProjectId ?? values.projectId)),
    [projects, values.supportProjectId, values.projectId],
  );

  const selectedProjectId = values.supportProjectId ?? values.projectId;
  const resolvedScopeState = scopeResolutionState || (scopeStatus === "InScope" ? "Matched" : scopeStatus);
  const isOutOfScope = resolvedScopeState === "OutOfScope";
  const isCorrected = resolvedScopeState === "Corrected";
  const isProjectSelected = selectedProjectId !== undefined;
  const isProjectUnavailable = isProjectSelected && !isLoadingProjects && !selectedProject;
  const isProjectActive = Boolean(selectedProject && selectedProject.isActive !== false);

  const hasCustomerCatalog = customers.length > 0;

  React.useEffect(() => {
    const selectedProjectId = values.supportProjectId ?? values.projectId;
    console.info("[TKT_PROJECT_DROPDOWN_DISPLAY]", JSON.stringify({
      event: "TKT_PROJECT_DROPDOWN_DISPLAY",
      selectedProjectId,
      selectedProject: selectedProject
        ? { id: selectedProject.id, code: selectedProject.code, label: selectedProject.label }
        : undefined,
      projectOptions: visibleProjects.map((project) => ({
        id: project.id,
        value: String(project.id),
        code: project.code,
        label: project.label,
      })),
    }));
  }, [selectedProject, values.projectId, values.supportProjectId, visibleProjects]);

  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phạm vi hỗ trợ</legend>
      <p className={styles.helper}>
        Nhập ít nhất 3 ký tự để lọc rồi chọn số sê-ri. Nếu tìm thấy, hệ thống sẽ tự động điền các trường liên quan; nếu không tìm thấy, Ticket được đánh dấu Ngoài phạm vi và có thể bổ sung Dự án/Khách hàng sau khi xác nhận.
      </p>

      <div className={styles.grid}>
        <div className={styles.selectField}>
          <TicketSerialPicker
            disabled={disabled}
            required
            error={errors.serial}
            loadOptions={loadSerialOptions || (async () => [])}
            onCommit={onCheckSerial}
            onInputChange={(value) => onChange("serial", value)}
            status={serialLookupStatus}
            value={values.serial}
          />
        </div>

        {loadDeviceOptions ? (
          <TicketDevicePicker
            className={styles.selectField}
            disabled={disabled || isOutOfScope || values.supportProjectId === undefined || isLoadingDevices}
            error={errors.deviceId}
            loadOptions={loadDeviceOptions}
            onChange={(option) => {
              if (onDeviceSelected) {
                onDeviceSelected(option);
                return;
              }
              onChange("deviceId", option.id);
            }}
            projectId={values.supportProjectId}
            selectedOption={visibleDevices.find((device) => device.id === values.deviceId)}
            value={values.deviceId}
          />
        ) : (
          <DropdownField
            className={styles.selectField}
            disabled={disabled || isOutOfScope || values.supportProjectId === undefined || isLoadingDevices}
            error={errors.deviceId}
            label={isLoadingDevices ? "Thiết bị (Đang tải...)" : "Thiết bị"}
            onChange={(value) => {
              const deviceId = value ? Number(value) : undefined;
              const selected = deviceId === undefined
                ? undefined
                : visibleDevices.find((device) => device.id === deviceId);
              if (selected && onDeviceSelected) {
                onDeviceSelected(selected);
                return;
              }
              onChange("deviceId", deviceId);
            }}
            options={visibleDevices.map((device) => ({ value: String(device.id), label: device.label }))}
            placeholder={values.supportProjectId === undefined ? "Vui lòng chọn Dự án trước" : "Không bắt buộc"}
            searchable
            value={values.deviceId === undefined ? "" : String(values.deviceId)}
          />
        )}

        <DropdownField
          className={styles.selectField}
          disabled={disabled}
          error={errors.customerId}
          label="Khách hàng"
          onChange={(value) => onChange("customerId", value ? Number(value) : undefined)}
          options={customers.map((customer) => ({ value: String(customer.id), label: customer.label }))}
          placeholder="Chọn Khách hàng..."
          searchable
          value={values.customerId === undefined ? "" : String(values.customerId)}
        />

        <DropdownField
          className={styles.selectField}
          disabled={disabled || (values.customerId === undefined && serialProjectIds.length === 0 && !isOutOfScope) || isLoadingProjects}
          error={errors.supportProjectId}
          label={isLoadingProjects ? "Dự án (Đang tải...)" : "Dự án"}
          onChange={(value) => onChange("supportProjectId", value ? Number(value) : undefined)}
          options={visibleProjects.map((project) => ({
            value: String(project.id),
            label: `${project.label}${project.isActive === false ? " (Ngưng hoạt động)" : ""}`,
          }))}
          placeholder={values.customerId === undefined && serialProjectIds.length === 0 && !isOutOfScope ? "Vui lòng chọn Khách hàng trước" : "Chọn Dự án..."}
          searchable
          value={values.supportProjectId === undefined ? "" : String(values.supportProjectId)}
        />
      </div>

      {serialLookupStatus !== "idle" && serialLookupMessage && (
        <div className={styles.noticeMargin}>
          <InlineAlert
            type={serialLookupStatus === "found" ? "success" : serialLookupStatus === "notFound" ? "warning" : serialLookupStatus === "error" ? "error" : "info"}
            message={serialLookupMessage}
          />
        </div>
      )}

      {isOutOfScope && (
        <div className={styles.noticeMargin}>
          <TextField
            label="Tên Dự án khách hàng cung cấp (nếu chưa có trong danh mục)"
            value={values.reportedProjectText || ""}
            onChange={(_, value) => onChange("reportedProjectText", value || undefined)}
            errorMessage={errors.reportedProjectText}
            disabled={disabled}
          />
          <TextField
            label="Nguồn số sê-ri"
            value={values.serialSource || ""}
            onChange={(_, value) => onChange("serialSource", value || undefined)}
            errorMessage={errors.serialSource}
            disabled={disabled}
          />
          <TextField
            label="Ghi chú xác minh"
            value={values.scopeVerificationNote || ""}
            onChange={(_, value) => onChange("scopeVerificationNote", value || undefined)}
            multiline
            rows={2}
            errorMessage={errors.scopeVerificationNote}
            disabled={disabled}
          />
          <Checkbox
            label="Tôi xác nhận số sê-ri do khách hàng cung cấp"
            checked={values.customerProvidedConfirmed === true}
            onChange={(_, checked) => onChange("customerProvidedConfirmed", checked === true)}
            disabled={disabled}
          />
          {selectedProject && values.customerId !== undefined && selectedProject.customerId !== undefined && selectedProject.customerId !== values.customerId && (
            <InlineAlert type="warning" message="Khách hàng đang chọn không khớp với Khách hàng của Dự án. Vui lòng kiểm tra lại và ghi rõ lý do xác minh." />
          )}
          {selectedProjectId !== undefined && (
            <Checkbox
              label="Xác nhận hiệu chỉnh phạm vi và áp dụng SLA của Dự án"
              checked={isCorrected || values.scopeCorrectionConfirmed === true}
              onChange={(_, checked) => onChange("scopeCorrectionConfirmed", checked === true)}
              disabled={disabled}
            />
          )}
          {errors.scopeCorrectionConfirmed && <span className={styles.fieldError} role="alert">{errors.scopeCorrectionConfirmed}</span>}
        </div>
      )}

      <TicketScopeOverrideAlert
        canOverrideScope={canOverrideScope}
        disabled={disabled}
        isOverride={values.isOverride}
        isProjectActive={isProjectActive}
        isProjectSelected={isProjectSelected}
        projectUnavailable={isProjectUnavailable}
        onChange={(field, val) => onChange(field, val)}
        overrideError={errors.overrideReason}
        overrideReason={values.overrideReason}
      />

      {!hasCustomerCatalog && (
        <div className={styles.noticeMargin}>
          <InlineAlert type="warning" message="Danh mục khách hàng đang được tải từ SharePoint." />
        </div>
      )}

      {(scopeError?.context?.scope === "Customer" || scopeError?.context?.scope === "Project" || scopeError?.context?.scope === "Device") && (
        <div className={styles.noticeMargin}>
          <InlineAlert type="error" message={scopeError.message} />
        </div>
      )}
    </fieldset>
  );
};
