import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { PriorityComboBoxField } from "./PriorityComboBoxField";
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
  severityDisabled?: boolean;
  severityLoading?: boolean;
  severityConfigurationMessage?: string;
  severityConfigurationWarning?: string;
  onChange(field: TicketClassificationField, value: number | string | undefined): void;
}

export const TicketClassificationFields: React.FC<ITicketClassificationFieldsProps> = ({
  values,
  errors,
  severities,
  priorities,
  ticketTypes,
  disabled,
  severityDisabled = false,
  severityLoading = false,
  severityConfigurationMessage,
  severityConfigurationWarning,
  onChange,
}) => {
  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phân loại và mức độ xử lý</legend>
      <p className={styles.helper}>
        Chọn mức độ nghiêm trọng, mức ưu tiên và loại yêu cầu để hệ thống tự động xác định cam kết SLA và nhóm chuyên viên hỗ trợ phù hợp.
      </p>
      <div className={styles.grid}>
        <DropdownField
          className={styles.selectField}
          disabled={disabled || severityDisabled || severityLoading}
          error={errors.severityId || severityConfigurationMessage}
          label="Mức độ nghiêm trọng (Severity)"
          onChange={(value) => onChange("severityId", value ? Number(value) : undefined)}
          options={severities.map((severity) => ({ value: String(severity.id), label: severity.label || severity.code }))}
          placeholder={severityLoading ? "Đang tải Severity theo SLA..." : "Chọn mức độ nghiêm trọng..."}
          required
          searchable
          value={values.severityId === undefined ? "" : String(values.severityId)}
        />
        <PriorityComboBoxField
          className={styles.selectField}
          disabled={disabled}
          error={errors.priority}
          label="Mức ưu tiên (Priority)"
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
      </div>
      {severityConfigurationWarning && (
        <InlineAlert type="warning" message={severityConfigurationWarning} />
      )}
    </fieldset>
  );
};
