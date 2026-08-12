import * as React from "react";
import { DropdownField } from "@core/ui/fields";
import type { TicketSeverity } from "@features/supportCore";
import type {
  ITicketTriageOption,
} from "../../models/ITicketTriage";
import { PriorityComboBoxField } from "../TicketForm/PriorityComboBoxField";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketTechnicalClassificationValues {
  severityId?: number;
  severity?: TicketSeverity;
  routingScopeType?: string;
  routingScopeValue?: string;
  ticketType?: string;
  priority?: string;
  categoryCode?: string;
}

export interface ITicketTechnicalClassificationFormProps {
  values: ITicketTechnicalClassificationValues;
  originalSeverityId?: number;
  originalSeverityLabel?: string;
  severities: readonly { id: number; code: string; label?: string }[];
  scopeTypes: readonly { value: string; label: string }[];
  scopeValues: readonly { value: string; label: string }[];
  ticketTypes: readonly ITicketTriageOption[];
  priorityOptions?: readonly { value: string; label: string }[];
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
  scopeTypes,
  scopeValues,
  ticketTypes,
  priorityOptions = [],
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

  // Guarantee current severityId is always present in dropdown options
  const severityDropdownOptions = React.useMemo(() => {
    const list = severities.map((sev) => ({
      value: String(sev.id),
      label: sev.label || `Mức ${sev.id} (${sev.code})`,
    }));
    if (values.severityId !== undefined && !list.some((opt) => opt.value === String(values.severityId))) {
      list.push({
        value: String(values.severityId),
        label: originalSeverityLabel || `Mức ${values.severityId}`,
      });
    }
    return list;
  }, [severities, values.severityId, originalSeverityLabel]);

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

      <div className={styles.formGrid}>
        <DropdownField
          disabled={disabled}
          error={errors.severityId}
          label="Mức độ nghiêm trọng"
          onChange={(val) => {
            const numId = val ? Number(val) : undefined;
            onChange("severityId", numId);
          }}
          options={severityDropdownOptions}
          placeholder="Chọn mức độ nghiêm trọng..."
          required
          value={values.severityId !== undefined ? String(values.severityId) : ""}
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
          error={errors.routingScopeType}
          label="Loại phạm vi"
          onChange={(val) => onChange("routingScopeType", val || "")}
          options={[...scopeTypes]}
          placeholder="Chọn loại phạm vi..."
          required
          value={values.routingScopeType || ""}
        />

        <DropdownField
          disabled={disabled || !values.routingScopeType}
          error={errors.routingScopeValue}
          label="Phạm vi phân bổ"
          onChange={(val) => onChange("routingScopeValue", val || "")}
          options={[...scopeValues]}
          placeholder="Chọn phạm vi..."
          required
          searchable
          value={values.routingScopeValue || ""}
        />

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
