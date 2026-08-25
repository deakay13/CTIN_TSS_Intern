import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { ITicketCommandErrorContext } from "../../contracts/ITicketContracts";
import { TicketDevicePicker, type ITicketDeviceOptionPage } from "./TicketDevicePicker";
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
  loadDeviceOptions?(keyword: string, nextLink?: string): Promise<ITicketDeviceOptionPage>;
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
  loadDeviceOptions,
  onChange,
}) => {
  const visibleProjects = React.useMemo(
    () => projects.filter((project) => values.customerId === undefined || project.customerId === undefined || project.customerId === values.customerId),
    [projects, values.customerId],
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
  const isProjectSelected = selectedProjectId !== undefined;
  const isProjectUnavailable = isProjectSelected && !selectedProject;
  const isProjectActive = Boolean(selectedProject && selectedProject.isActive !== false);

  const serialOptions = React.useMemo(() => {
    const uniqueSerials = new Map<string, string>();
    visibleDevices.forEach((device) => {
      const sn = (device.serial || device.serialNumber || "").trim();
      if (sn && !uniqueSerials.has(sn)) {
        uniqueSerials.set(sn, sn);
      }
    });
    return Array.from(uniqueSerials.entries()).map(([sn, label]) => ({
      value: sn,
      label,
    }));
  }, [visibleDevices]);

  const isSerialNotInMasterData = Boolean(
    values.serial &&
    values.serial.trim() &&
    !serialOptions.some((opt) => opt.value.toLowerCase() === values.serial.trim().toLowerCase()),
  );

  const serialOptionsWithCurrent = React.useMemo(() => {
    if (!values.serial || serialOptions.some((opt) => opt.value === values.serial)) {
      return serialOptions;
    }
    return [{ value: values.serial, label: `${values.serial} (Tùy chỉnh)` }, ...serialOptions];
  }, [serialOptions, values.serial]);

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
        label: project.code || project.label,
      })),
    }));
  }, [selectedProject, values.projectId, values.supportProjectId, visibleProjects]);

  React.useEffect(() => {
    if (!isSerialNotInMasterData) return;
    console.warn("[TKT_INTAKE_SERIAL_NOT_IN_CATALOG]", JSON.stringify({
      event: "TKT_INTAKE_SERIAL_NOT_IN_CATALOG",
      selectedScope: {
        customerId: values.customerId,
        projectId: values.supportProjectId ?? values.projectId,
        deviceId: values.deviceId,
        serial: values.serial,
      },
      selectedProject: selectedProject
        ? { id: selectedProject.id, label: selectedProject.label, code: selectedProject.code }
        : undefined,
      availableDevices: visibleDevices.map((device) => ({
        id: device.id,
        label: device.label,
        serial: device.serial || device.serialNumber,
        projectId: device.supportProjectId,
      })),
      availableSerials: serialOptions.map((option) => option.value),
    }));
  }, [isSerialNotInMasterData, selectedProject, serialOptions, values, visibleDevices]);

  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phạm vi hỗ trợ</legend>
      <p className={styles.helper}>
        Chọn khách hàng và dự án hỗ trợ. Khi thay đổi khách hàng hoặc dự án, thông tin thiết bị và số sê-ri tương ứng sẽ được đặt lại để bảo đảm tính nhất quán.
      </p>

      <div className={styles.grid}>
        <DropdownField
          className={styles.selectField}
          disabled={disabled}
          error={errors.customerId}
          label="Khách hàng"
          onChange={(value) => onChange("customerId", value ? Number(value) : undefined)}
          options={customers.map((customer) => ({ value: String(customer.id), label: customer.label }))}
          placeholder="Chọn Khách hàng..."
          required
          searchable
          value={values.customerId === undefined ? "" : String(values.customerId)}
        />

        <DropdownField
          className={styles.selectField}
          disabled={disabled || values.customerId === undefined || isLoadingProjects}
          error={errors.supportProjectId}
          label={isLoadingProjects ? "Dự án (Đang tải...)" : "Dự án"}
          onChange={(value) => onChange("supportProjectId", value ? Number(value) : undefined)}
          options={visibleProjects.map((project) => ({
            value: String(project.id),
            label: `${project.code || project.label}${project.isActive === false ? " (Ngưng hoạt động)" : ""}`,
          }))}
          placeholder={values.customerId === undefined ? "Vui lòng chọn Khách hàng trước" : "Chọn Dự án..."}
          required
          searchable
          value={values.supportProjectId === undefined ? "" : String(values.supportProjectId)}
        />

        {loadDeviceOptions ? (
          <TicketDevicePicker
            className={styles.selectField}
            disabled={disabled || values.supportProjectId === undefined || isLoadingDevices}
            error={errors.deviceId}
            loadOptions={loadDeviceOptions}
            onChange={(option) => {
              onChange("deviceId", option.id);
              onChange("serial", option.serial || option.serialNumber || "");
            }}
            projectId={values.supportProjectId}
            selectedOption={visibleDevices.find((device) => device.id === values.deviceId)}
            value={values.deviceId}
          />
        ) : (
          <DropdownField
            className={styles.selectField}
            disabled={disabled || values.supportProjectId === undefined || isLoadingDevices}
            error={errors.deviceId}
            label={isLoadingDevices ? "Thiết bị (Đang tải...)" : "Thiết bị"}
            onChange={(value) => onChange("deviceId", value ? Number(value) : undefined)}
            options={visibleDevices.map((device) => ({ value: String(device.id), label: device.label }))}
            placeholder={values.supportProjectId === undefined ? "Vui lòng chọn Dự án trước" : "Không bắt buộc"}
            searchable
            value={values.deviceId === undefined ? "" : String(values.deviceId)}
          />
        )}

        <DropdownField
          className={styles.selectField}
          disabled={disabled || values.supportProjectId === undefined}
          error={errors.serial}
          label="Số sê-ri"
          onChange={(value) => onChange("serial", value || "")}
          options={serialOptionsWithCurrent}
          placeholder="Chọn hoặc nhập số sê-ri..."
          searchable
          value={values.serial || ""}
        />
      </div>

      {isSerialNotInMasterData && (
        <div className={styles.noticeMargin}>
          <InlineAlert
            type="warning"
            message="Không tìm thấy thiết bị theo số sê-ri này trong danh mục dữ liệu của dự án. Hệ thống vẫn cho phép giữ giá trị nếu đã được xác minh."
          />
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
