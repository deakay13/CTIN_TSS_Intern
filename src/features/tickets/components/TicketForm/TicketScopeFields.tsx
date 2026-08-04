import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "./TicketForm.module.scss";

export interface ITicketCustomerOption { id: number; label: string; }
export interface ITicketScopeProjectOption { id: number; label: string; customerId?: number; }
export interface ITicketDeviceOption { id: number; label: string; serial?: string; serialNumber?: string; supportProjectId?: number; }

export interface ITicketScopeValues {
  customerId?: number;
  supportProjectId?: number;
  projectId?: number;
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

  const serialOptionsWithCurrent = React.useMemo(() => {
    if (!values.serial || serialOptions.some((opt) => opt.value === values.serial)) {
      return serialOptions;
    }
    return [{ value: values.serial, label: values.serial }, ...serialOptions];
  }, [serialOptions, values.serial]);

  const hasCustomerCatalog = customers.length > 0;

  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phạm vi hỗ trợ</legend>
      <p className={styles.helper}>Customer và Project là bắt buộc. Khi thay đổi phạm vi, thiết bị và serial sẽ được xoá để tránh gửi sai scope.</p>
      <div className={styles.grid}>
        <DropdownField
          className={styles.selectField}
          disabled={disabled}
          error={errors.customerId}
          label="Customer"
          onChange={(value) => onChange("customerId", value ? Number(value) : undefined)}
          options={customers.map((customer) => ({ value: String(customer.id), label: customer.label }))}
          placeholder="Chọn Customer"
          required
          searchable
          value={values.customerId === undefined ? "" : String(values.customerId)}
        />
        <DropdownField
          className={styles.selectField}
          disabled={disabled}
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
          disabled={disabled}
          error={errors.deviceId}
          label="Thiết bị"
          onChange={(value) => onChange("deviceId", value ? Number(value) : undefined)}
          options={visibleDevices.map((device) => ({ value: String(device.id), label: device.label }))}
          placeholder="Không bắt buộc"
          searchable
          value={values.deviceId === undefined ? "" : String(values.deviceId)}
        />
        <DropdownField
          className={styles.selectField}
          disabled={disabled}
          error={errors.serial}
          label="Serial Number"
          onChange={(value) => onChange("serial", value || "")}
          options={serialOptionsWithCurrent}
          placeholder="Chọn Serial Number"
          searchable
          value={values.serial || ""}
        />
      </div>
      {!hasCustomerCatalog && (
        <div className={styles.serialNotice}>
          <InlineAlert type="warning" message="Danh mục Customer chưa được inject từ HTKT/MDM. Không thể chọn hoặc tạo Ticket đúng scope cho đến khi consumer port được cung cấp." />
        </div>
      )}
    </fieldset>
  );
};
