import * as React from "react";
import { DropdownField } from "@core/ui/fields";
import type { TicketSeverity } from "@features/supportCore";
import type {
  ITicketCategoryOption,
  ITicketTriageOption,
} from "../../models/ITicketTriage";
import { PriorityComboBoxField } from "../TicketForm/PriorityComboBoxField";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketTechnicalClassificationValues {
  severityId?: number;
  severity?: TicketSeverity;
  technology?: string;
  ticketType?: string;
  priority?: string;
  categoryCode?: string;
}

export interface ITicketTechnicalClassificationFormProps {
  values: ITicketTechnicalClassificationValues;
  originalSeverityId?: number;
  originalSeverityLabel?: string;
  severities: readonly { id: number; code: string; label?: string }[];
  technologies: readonly ITicketCategoryOption[];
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
  technologies,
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

  // Guarantee current technology is always present in dropdown options
  const techOptions = React.useMemo(() => {
    const list = technologies.map((tech) => ({
      value: tech.label || String(tech.id),
      label: tech.label,
    }));
    if (values.technology && !list.some((opt) => opt.value === values.technology)) {
      list.push({
        value: values.technology,
        label: values.technology,
      });
    }
    return list;
  }, [technologies, values.technology]);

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
      <h5>2. Phân loại Kỹ thuật</h5>

      <div className={styles.formGrid}>
        <DropdownField
          disabled={disabled}
          error={errors.severityId}
          label="Mức độ nghiêm trọng (Severity)"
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
          error={errors.technology}
          label="Công nghệ (Technology)"
          onChange={(val) => onChange("technology", val || "")}
          options={techOptions}
          placeholder="Chọn lĩnh vực công nghệ..."
          required
          searchable
          value={values.technology || ""}
        />

        <DropdownField
          disabled={disabled}
          error={errors.ticketType}
          label="Loại phiếu yêu cầu (Ticket Type)"
          onChange={(val) => onChange("ticketType", val || "")}
          options={typeOptions}
          placeholder="Chọn loại phiếu yêu cầu..."
          required
          value={values.ticketType || ""}
        />

        <PriorityComboBoxField
          disabled={disabled}
          error={errors.priority}
          label="Mức ưu tiên (Priority)"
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
