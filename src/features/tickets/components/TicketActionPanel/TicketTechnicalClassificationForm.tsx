import * as React from "react";
import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { TicketSeverity } from "@features/supportCore";
import type {
  ITicketTypeChoice,
} from "../../models/ITicketTriage";
import { PriorityComboBoxField } from "../TicketForm/PriorityComboBoxField";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketTechnicalClassificationValues {
  severityId?: number;
  severity?: TicketSeverity;
  ticketType?: string;
  priority?: string;
  categoryCode?: string;
}

export interface ITicketTechnicalClassificationFormProps {
  values: ITicketTechnicalClassificationValues;
  originalSeverityId?: number;
  originalSeverityLabel?: string;
  severities: readonly { id: number; code: string; label?: string }[];
  ticketTypes: readonly ITicketTypeChoice[];
  priorityOptions?: readonly { value: string; label: string }[];
  isLoadingSeverities?: boolean;
  severityConfigurationMessage?: string;
  disabled?: boolean;
  errors?: Partial<Record<keyof ITicketTechnicalClassificationValues, string>>;
  onChange<K extends keyof ITicketTechnicalClassificationValues>(
    field: K,
    value: ITicketTechnicalClassificationValues[K],
  ): void;
}

export const TicketTechnicalClassificationForm: React.FC<ITicketTechnicalClassificationFormProps> = ({
  values,
  originalSeverityId,
  originalSeverityLabel,
  severities,
  ticketTypes,
  priorityOptions = [],
  isLoadingSeverities = false,
  severityConfigurationMessage,
  disabled = false,
  errors = {},
  onChange,
}) => {
  const selectedSeverity = React.useMemo(
    () => severities.find((s) => s.id === values.severityId),
    [severities, values.severityId],
  );

  const hasSeverityChanged = Boolean(
    originalSeverityId && values.severityId && originalSeverityId !== values.severityId,
  );

  const severityDropdownOptions = React.useMemo(() => {
    return severities.map((sev) => ({
      value: String(sev.id),
      label: sev.label || `Mức ${sev.id} (${sev.code})`,
    }));
  }, [severities]);

  // Guarantee current ticketType is always present in dropdown options
  const typeOptions = React.useMemo(() => {
    const list = ticketTypes.map((type) => ({
      value: type.key || type.label,
      label: type.label,
    }));
    if (values.ticketType && !list.some((opt) => opt.value === values.ticketType)) {
      list.push({
        value: values.ticketType,
        label: values.ticketType,
      });
    }
    return list;
  }, [ticketTypes, values.ticketType]);

  // Guarantee current priority is present in options
  const effectivePriorityOptions = React.useMemo(() => {
    const list = [...priorityOptions];
    if (values.priority && !list.some((opt) => opt.value === values.priority)) {
      list.push({
        value: values.priority,
        label: values.priority,
      });
    }
    return list;
  }, [priorityOptions, values.priority]);

  return (
    <div className={styles.triageStepCard}>
      <h5>2. Phân loại</h5>

      {isLoadingSeverities && (
        <div className={styles.loadingBox} role="status">
          Đang tải mức độ nghiêm trọng theo cấu hình SLA của dự án...
        </div>
      )}
      {!isLoadingSeverities && severityConfigurationMessage && (
        <InlineAlert type="warning" message={severityConfigurationMessage} />
      )}

      <div className={styles.formGrid}>
        <DropdownField
          disabled={disabled || isLoadingSeverities || severityDropdownOptions.length === 0}
          error={errors.severityId}
          label="Mức độ nghiêm trọng"
          onChange={(val) => {
            const numId = val ? Number(val) : undefined;
            onChange("severityId", numId);
          }}
          options={severityDropdownOptions}
          placeholder="Chọn mức độ nghiêm trọng..."
          required
          value={selectedSeverity ? String(selectedSeverity.id) : ""}
        />

        {hasSeverityChanged && (
          <div className={styles.changeNotice}>
            <span>Giá trị ban đầu: <strong>{originalSeverityLabel || `Mức ${originalSeverityId}`}</strong></span>
            <span className={styles.arrowIcon}>→</span>
            <span>Giá trị mới: <strong>{selectedSeverity?.label || selectedSeverity?.code || `Mức ${values.severityId}`}</strong></span>
          </div>
        )}

        <DropdownField
          disabled={disabled}
          error={errors.ticketType}
          label="Loại phiếu yêu cầu"
          onChange={(val) => onChange("ticketType", val || "")}
          options={typeOptions}
          placeholder="Chọn loại phiếu yêu cầu..."
          required
          value={values.ticketType || ""}
        />

        <PriorityComboBoxField
          disabled={disabled}
          error={errors.priority}
          label="Mức ưu tiên"
          onChange={(val) => onChange("priority", val || "")}
          options={effectivePriorityOptions}
          placeholder="Chọn mức ưu tiên..."
          required
          value={values.priority || ""}
        />
      </div>
    </div>
  );
};
