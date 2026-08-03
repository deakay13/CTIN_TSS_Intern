import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import styles from "./TicketForm.module.scss";

export interface ITicketSeverityOption {
  id: number;
  code: string;
  label?: string;
}

export interface ITicketPriorityOption {
  value: string;
  label: string;
}

export interface ITicketClassificationValues {
  severityId?: number;
  priority?: string;
}

export type TicketClassificationField = keyof ITicketClassificationValues;

export interface ITicketClassificationFieldsProps {
  values: ITicketClassificationValues;
  errors: Partial<Record<TicketClassificationField, string>>;
  severities: readonly ITicketSeverityOption[];
  priorities: readonly ITicketPriorityOption[];
  disabled?: boolean;
  onChange(field: TicketClassificationField, value: number | string | undefined): void;
}

export const TicketClassificationFields: React.FC<ITicketClassificationFieldsProps> = ({
  values,
  errors,
  severities,
  priorities,
  disabled,
  onChange,
}) => (
  <fieldset className={styles.section} disabled={disabled}>
    <legend>Phân loại và mức độ xử lý</legend>
    <p className={styles.helper}>Severity được lưu bằng SeverityId lookup; Priority lấy từ danh sách Choice đã được cấu hình.</p>
    <div className={styles.grid}>
      <DropdownField
        className={styles.selectField}
        label="Severity"
        required
        searchable
        placeholder="Chọn Severity"
        disabled={disabled}
        value={values.severityId === undefined ? "" : String(values.severityId)}
        options={severities.map((severity) => ({ value: String(severity.id), label: severity.label || severity.code }))}
        error={errors.severityId}
        onChange={(severityId) => onChange("severityId", severityId ? Number(severityId) : undefined)}
      />
      <DropdownField
        className={styles.selectField}
        label="Priority"
        required
        placeholder="Chọn Priority"
        disabled={disabled}
        value={values.priority || ""}
        options={[...priorities]}
        error={errors.priority}
        onChange={(priority) => onChange("priority", priority || undefined)}
      />
    </div>
  </fieldset>
);
