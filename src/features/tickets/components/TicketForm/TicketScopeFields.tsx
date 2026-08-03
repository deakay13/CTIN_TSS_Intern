import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "./TicketForm.module.scss";

export interface ITicketCustomerOption { id: number; label: string; }
export interface ITicketScopeProjectOption { id: number; label: string; customerId?: number; }
export interface ITicketDeviceOption { id: number; label: string; serial?: string; supportProjectId?: number; }

export interface ITicketScopeValues {
  customerId?: number;
  supportProjectId?: number;
  deviceId?: number;
  serial: string;
}

export type TicketScopeField = keyof ITicketScopeValues;

export interface ITicketScopeFieldsProps {
  values: ITicketScopeValues;
  errors: Partial<Record<TicketScopeField, string>>;
  customers: readonly ITicketCustomerOption[];
  projects: readonly ITicketScopeProjectOption[];
  devices: readonly ITicketDeviceOption[];
  disabled?: boolean;
  onChange(field: TicketScopeField, value: number | string | undefined): void;
}

/** Scope fields only display catalog data supplied by the caller; they do not resolve serials themselves. */
export const TicketScopeFields: React.FC<ITicketScopeFieldsProps> = ({
  values,
  errors,
  customers,
  projects,
  devices,
  disabled,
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
  const hasCustomerCatalog = customers.length > 0;

  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phạm vi hỗ trợ</legend>
      <p className={styles.helper}>Customer và Project là bắt buộc. Khi thay đổi phạm vi, thiết bị và serial sẽ được xoá để tránh gửi sai scope.</p>
      <div className={styles.grid}>
        <DropdownField
          className={styles.selectField}
          disabled={disabled || !hasCustomerCatalog}
          error={errors.customerId}
          label="Customer"
          onChange={(value) => onChange("customerId", value ? Number(value) : undefined)}
          options={customers.map((customer) => ({ value: String(customer.id), label: customer.label }))}
          placeholder={hasCustomerCatalog ? "Chọn Customer" : "Chưa có dữ liệu Customer"}
          required
          searchable
          value={values.customerId === undefined ? "" : String(values.customerId)}
        />
        <DropdownField
          className={styles.selectField}
          disabled={disabled || values.customerId === undefined}
          error={errors.supportProjectId}
          label="Project"
          onChange={(value) => onChange("supportProjectId", value ? Number(value) : undefined)}
          options={visibleProjects.map((project) => ({ value: String(project.id), label: project.label }))}
          placeholder="Chọn Project"
          required
          searchable
          value={values.supportProjectId === undefined ? "" : String(values.supportProjectId)}
        />
        <DropdownField
          className={styles.selectField}
          disabled={disabled || values.supportProjectId === undefined}
          error={errors.deviceId}
          label="Thiết bị"
          onChange={(value) => onChange("deviceId", value ? Number(value) : undefined)}
          options={visibleDevices.map((device) => ({ value: String(device.id), label: device.label }))}
          placeholder="Không bắt buộc"
          searchable
          value={values.deviceId === undefined ? "" : String(values.deviceId)}
        />
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Serial Number</span>
          <input
            aria-invalid={Boolean(errors.serial)}
            aria-label="Serial Number"
            className={`${styles.textInput} ${errors.serial ? styles.hasError : ""}`}
            disabled={disabled}
            onChange={(event) => onChange("serial", event.target.value)}
            value={values.serial}
          />
          {errors.serial && <span className={styles.fieldError}>{errors.serial}</span>}
        </label>
      </div>
      {!hasCustomerCatalog && (
        <div className={styles.serialNotice}>
          <InlineAlert type="warning" message="Danh mục Customer chưa được inject từ HTKT/MDM. Không thể chọn hoặc tạo Ticket đúng scope cho đến khi consumer port được cung cấp." />
        </div>
      )}
      {values.serial.trim() && (
        <div className={styles.serialNotice}>
          <InlineAlert type="info" message="Serial đã được ghi nhận để tra cứu. Tự động phân giải Device/Customer/Project chỉ được bật khi serial resolver thật được inject." />
        </div>
      )}
    </fieldset>
  );
};
