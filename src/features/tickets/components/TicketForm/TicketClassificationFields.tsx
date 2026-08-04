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
        disabled={disabled}
        error={errors.severityId}
        label="Severity"
        onChange={(value) => onChange("severityId", value ? Number(value) : undefined)}
        options={severities.map((severity) => ({ value: String(severity.id), label: severity.label || severity.code }))}
        placeholder="Chọn Severity"
        required
        searchable
        value={values.severityId === undefined ? "" : String(values.severityId)}
      />
      <DropdownField
        className={styles.selectField}
        disabled={disabled}
        error={errors.priority}
        label="Priority"
        onChange={(value) => onChange("priority", value || undefined)}
        options={[...priorities]}
        placeholder="Chọn Priority"
        required
        searchable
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
        searchable
        value={values.ticketType || ""}
      />
    </div>
  </fieldset>
);
