import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import styles from "./TicketForm.module.scss";

export interface ITicketCustomerOption {
  id: number;
  label: string;
}

export interface ITicketScopeProjectOption {
  id: number;
  label: string;
  customerId?: number;
}

export interface ITicketDeviceOption {
  id: number;
  label: string;
  serial?: string;
  supportProjectId?: number;
}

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

  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phạm vi hỗ trợ</legend>
      <p className={styles.helper}>Chọn Customer và Project đang hoạt động để kiểm tra phạm vi service trước khi tạo Ticket.</p>
      <div className={styles.grid}>
        <DropdownField
          className={styles.selectField}
          label="Customer"
          required
          searchable
          placeholder="Chọn Customer"
          disabled={disabled}
          value={values.customerId === undefined ? "" : String(values.customerId)}
          options={customers.map((customer) => ({ value: String(customer.id), label: customer.label }))}
          error={errors.customerId}
          onChange={(customerId) => onChange("customerId", customerId ? Number(customerId) : undefined)}
        />
        <DropdownField
          className={styles.selectField}
          label="Project"
          required
          searchable
          placeholder="Chọn Project"
          disabled={disabled || values.customerId === undefined}
          value={values.supportProjectId === undefined ? "" : String(values.supportProjectId)}
          options={visibleProjects.map((project) => ({ value: String(project.id), label: project.label }))}
          error={errors.supportProjectId}
          onChange={(projectId) => onChange("supportProjectId", projectId ? Number(projectId) : undefined)}
        />
        <DropdownField
          className={styles.selectField}
          label="Thiết bị"
          searchable
          placeholder="Không bắt buộc"
          disabled={disabled || values.supportProjectId === undefined}
          value={values.deviceId === undefined ? "" : String(values.deviceId)}
          options={visibleDevices.map((device) => ({ value: String(device.id), label: device.label }))}
          error={errors.deviceId}
          onChange={(deviceId) => onChange("deviceId", deviceId ? Number(deviceId) : undefined)}
        />
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Serial Number</span>
          <input
            className={`${styles.textInput} ${errors.serial ? styles.hasError : ""}`}
            aria-label="Serial Number"
            aria-invalid={Boolean(errors.serial)}
            value={values.serial}
            disabled={disabled}
            onChange={(event) => onChange("serial", event.target.value)}
          />
          {errors.serial && <span className={styles.fieldError}>{errors.serial}</span>}
        </label>
      </div>
    </fieldset>
  );
};
