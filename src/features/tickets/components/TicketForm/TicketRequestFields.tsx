import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { TICKET_SOURCES, type TicketSource } from "@features/supportCore";
import styles from "./TicketForm.module.scss";

export interface ITicketRequestValues {
  summary: string;
  description: string;
  requesterEmail: string;
  source: TicketSource;
}

export type TicketRequestField = keyof ITicketRequestValues;

export interface ITicketRequestFieldsProps {
  values: ITicketRequestValues;
  errors: Partial<Record<TicketRequestField, string>>;
  disabled?: boolean;
  onChange(field: TicketRequestField, value: string | TicketSource): void;
}

export const TicketRequestFields: React.FC<ITicketRequestFieldsProps> = ({
  values,
  errors,
  disabled,
  onChange,
}) => (
  <fieldset className={styles.section} disabled={disabled}>
    <legend>Thông tin yêu cầu</legend>
    <div className={styles.grid}>
      <label className={`${styles.field} ${styles.fullWidth}`}>
        <span className={styles.fieldLabel}>Tóm tắt <b aria-hidden="true">*</b></span>
        <input
          className={`${styles.textInput} ${errors.summary ? styles.hasError : ""}`}
          aria-label="Tóm tắt"
          aria-invalid={Boolean(errors.summary)}
          aria-describedby={errors.summary ? "ticket-summary-error" : undefined}
          value={values.summary}
          disabled={disabled}
          onChange={(event) => onChange("summary", event.target.value)}
        />
        {errors.summary && <span id="ticket-summary-error" className={styles.fieldError}>{errors.summary}</span>}
      </label>

      <label className={`${styles.field} ${styles.fullWidth}`}>
        <span className={styles.fieldLabel}>Mô tả <b aria-hidden="true">*</b></span>
        <textarea
          className={`${styles.textArea} ${errors.description ? styles.hasError : ""}`}
          aria-label="Mô tả"
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? "ticket-description-error" : undefined}
          value={values.description}
          disabled={disabled}
          rows={5}
          onChange={(event) => onChange("description", event.target.value)}
        />
        {errors.description && <span id="ticket-description-error" className={styles.fieldError}>{errors.description}</span>}
      </label>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>Email người yêu cầu <b aria-hidden="true">*</b></span>
        <input
          className={`${styles.textInput} ${errors.requesterEmail ? styles.hasError : ""}`}
          aria-label="Email người yêu cầu"
          aria-invalid={Boolean(errors.requesterEmail)}
          aria-describedby={errors.requesterEmail ? "ticket-requester-email-error" : undefined}
          type="email"
          value={values.requesterEmail}
          disabled={disabled}
          onChange={(event) => onChange("requesterEmail", event.target.value)}
        />
        {errors.requesterEmail && <span id="ticket-requester-email-error" className={styles.fieldError}>{errors.requesterEmail}</span>}
      </label>

      <DropdownField
        className={styles.selectField}
        label="Kênh tiếp nhận"
        required
        disabled={disabled}
        value={values.source}
        options={TICKET_SOURCES.map((source) => ({ value: source, label: source }))}
        error={errors.source}
        onChange={(source) => onChange("source", source as TicketSource)}
      />
    </div>
  </fieldset>
);
