import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { PriorityComboBoxField } from "./PriorityComboBoxField";
import styles from "../../styles/TicketForm.module.scss";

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
  severityLoading?: boolean;
  severityConfigurationMessage?: string;
  severityConfigurationWarning?: string;
  /** OutOfScope SLA supplies severity from its published definition. */
  severityRequired?: boolean;
  /** Display-only label for a severity derived from a non-project SLA. */
  severityDisplayOverride?: string;
  /** Published SLA currently resolved for the selected classification. */
  slaName?: string;
  slaLoading?: boolean;
  onChange(field: TicketClassificationField, value: number | string | undefined): void;
}

export const TicketClassificationFields: React.FC<ITicketClassificationFieldsProps> = ({
  values,
  errors,
  severities,
  priorities,
  ticketTypes,
  disabled,
  severityLoading = false,
  severityConfigurationMessage,
  severityConfigurationWarning,
  severityRequired = true,
  severityDisplayOverride,
  slaName,
  slaLoading = false,
  onChange,
}) => {
  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phân loại và mức độ xử lý</legend>
      <p className={styles.helper}>
        Hệ thống tự xác định mức độ nghiêm trọng theo SLA của dự án. Chọn mức ưu tiên và loại yêu cầu để hoàn tất phân loại.
      </p>
      <div className={styles.grid}>
        {severityDisplayOverride ? (
          <div className={styles.readOnlyField}>
            <span className={styles.fieldLabel}>Mức độ nghiêm trọng</span>
            <div className={styles.readOnlyValue} role="status" aria-label="Mức độ nghiêm trọng">
              {severityDisplayOverride}
            </div>
          </div>
        ) : (
          <DropdownField
            className={severityLoading ? `${styles.selectField} ${styles.selectFieldLoading}` : styles.selectField}
            disabled={disabled || severityLoading}
            error={severityLoading ? undefined : errors.severityId}
            label="Mức độ nghiêm trọng"
            onChange={(value) => onChange("severityId", value ? Number(value) : undefined)}
            options={severities.map((severity) => ({ value: String(severity.id), label: severity.label || severity.code }))}
            placeholder={severityLoading ? "Đang tải mức độ nghiêm trọng..." : "Chọn mức độ nghiêm trọng..."}
            required={severityRequired}
            searchable
            value={severityLoading || severityConfigurationMessage || values.severityId === undefined ? "" : String(values.severityId)}
          />
        )}
        <PriorityComboBoxField
          className={styles.selectField}
          disabled={disabled}
          error={errors.priority}
          label="Mức ưu tiên"
          onChange={(val) => onChange("priority", val)}
          options={priorities}
          placeholder="Chọn mức ưu tiên (P1, P2, P3, P4)..."
          required
          value={values.priority || ""}
        />
        <DropdownField
          className={styles.selectField}
          disabled={disabled}
          error={errors.ticketType}
          label="Loại phiếu yêu cầu"
          onChange={(value) => onChange("ticketType", value || undefined)}
          options={[...ticketTypes]}
          placeholder="Chọn loại phiếu yêu cầu..."
          required
          searchable
          value={values.ticketType || ""}
        />
        <div className={styles.readOnlyField}>
          <span className={styles.fieldLabel}>SLA áp dụng</span>
          <div className={styles.readOnlyValue} role="status" aria-label="SLA áp dụng">
            {slaLoading ? "Đang xác định SLA..." : slaName || "Chưa xác định"}
          </div>
        </div>
      </div>
      {severityLoading && (
        <InlineAlert type="info" message="Đang tải mức độ nghiêm trọng theo liên kết SLA của dự án..." />
      )}
      {severityConfigurationMessage && !severityLoading && (
        <InlineAlert type="warning" message={severityConfigurationMessage} />
      )}
      {severityConfigurationWarning && (
        <InlineAlert type="warning" message={severityConfigurationWarning} />
      )}
    </fieldset>
  );
};
