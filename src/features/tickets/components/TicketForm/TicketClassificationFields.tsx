import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import styles from "./TicketForm.module.scss";

export interface ITicketSeverityOption { id: number; code: string; label?: string; }
export interface ITicketPriorityOption { value: string; label: string; }
export interface ITicketTypeOption { value: string; label: string; }

export interface ITicketClassificationValues {
  severityId?: number;
  priority?: string;
  ticketType?: string;
}

export type TicketClassificationField = keyof ITicketClassificationValues;

export interface ITicketClassificationFieldsProps {
  values: ITicketClassificationValues;
  errors: Partial<Record<TicketClassificationField, string>>;
  severities: readonly ITicketSeverityOption[];
  priorities: readonly ITicketPriorityOption[];
  ticketTypes: readonly ITicketTypeOption[];
  disabled?: boolean;
  onChange(field: TicketClassificationField, value: number | string | undefined): void;
}

/** Classification values; Severity submits its lookup ID rather than a legacy string. */
export const TicketClassificationFields: React.FC<ITicketClassificationFieldsProps> = ({
  values,
  errors,
  severities,
  priorities,
  ticketTypes,
  disabled,
  onChange,
}) => (
  <fieldset className={styles.section} disabled={disabled}>
    <legend>Phân loại và mức độ xử lý</legend>
    <p className={styles.helper}>Severity được lưu bằng SeverityId lookup. Priority và loại phiếu dùng Choice token đã được xác nhận.</p>
    <div className={styles.grid}>
      <DropdownField
        className={styles.selectField}
        disabled={disabled || severities.length === 0}
        error={errors.severityId}
        label="Severity"
        onChange={(value) => onChange("severityId", value ? Number(value) : undefined)}
        options={severities.map((severity) => ({ value: String(severity.id), label: severity.label || severity.code }))}
        placeholder={severities.length > 0 ? "Chọn Severity" : "Chưa có Severity khả dụng"}
        required
        searchable
        value={values.severityId === undefined ? "" : String(values.severityId)}
      />
      <DropdownField
        className={styles.selectField}
        disabled={disabled || priorities.length === 0}
        error={errors.priority}
        label="Priority"
        onChange={(value) => onChange("priority", value || undefined)}
        options={[...priorities]}
        placeholder={priorities.length > 0 ? "Chọn Priority" : "Chưa có Priority khả dụng"}
        required
        value={values.priority || ""}
      />
      <DropdownField
        className={styles.selectField}
        disabled={disabled}
        error={errors.ticketType}
        label="Loại phiếu"
        onChange={(value) => onChange("ticketType", value || undefined)}
        options={[...ticketTypes]}
        placeholder="Chọn loại phiếu"
        required
        value={values.ticketType || ""}
      />
    </div>
    {(severities.length === 0 || priorities.length === 0) && (
      <div className={styles.serialNotice}>
        <span className={styles.fieldError}>Severity và Priority chưa được inject từ catalog/configuration đã xác nhận; không dùng giá trị giả để mở form.</span>
      </div>
    )}
  </fieldset>
);
