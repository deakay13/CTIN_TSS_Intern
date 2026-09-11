import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { TICKET_CREATE_SOURCES, type TicketSource } from "@features/supportCore";
import styles from "../../styles/TicketForm.module.scss";

export { TICKET_CREATE_SOURCES };

export interface ITicketRequestValues {
  summary: string;
  description: string;
  requesterName: string;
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

/** Requester and intake-channel fields. Does not resolve a requester identity. */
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
        <span className={styles.fieldLabel}>Tiêu đề <b aria-hidden="true">*</b></span>
        <input
          aria-describedby={errors.summary ? "ticket-summary-error" : undefined}
          aria-invalid={Boolean(errors.summary)}
          aria-label="Tiêu đề"
          className={`${styles.textInput} ${errors.summary ? styles.hasError : ""}`}
          disabled={disabled}
          onChange={(event) => onChange("summary", event.target.value)}
          value={values.summary}
        />
        {errors.summary && <span id="ticket-summary-error" className={styles.fieldError}>{errors.summary}</span>}
      </label>

      <label className={`${styles.field} ${styles.fullWidth}`}>
        <span className={styles.fieldLabel}>Mô tả <b aria-hidden="true">*</b></span>
        <textarea
          aria-describedby={errors.description ? "ticket-description-error" : undefined}
          aria-invalid={Boolean(errors.description)}
          aria-label="Mô tả"
          className={`${styles.textArea} ${errors.description ? styles.hasError : ""}`}
          disabled={disabled}
          onChange={(event) => onChange("description", event.target.value)}
          rows={5}
          value={values.description}
        />
        {errors.description && <span id="ticket-description-error" className={styles.fieldError}>{errors.description}</span>}
      </label>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>Tên người yêu cầu</span>
        <input
          aria-describedby={errors.requesterName ? "ticket-requester-name-error" : undefined}
          aria-invalid={Boolean(errors.requesterName)}
          aria-label="Tên người yêu cầu"
          className={`${styles.textInput} ${errors.requesterName ? styles.hasError : ""}`}
          disabled={disabled}
          onChange={(event) => onChange("requesterName", event.target.value)}
          value={values.requesterName}
        />
        {errors.requesterName && <span id="ticket-requester-name-error" className={styles.fieldError}>{errors.requesterName}</span>}
      </label>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>
          Email người yêu cầu {values.source === "Email" && <b aria-hidden="true">*</b>}
        </span>
        <input
          aria-describedby={errors.requesterEmail ? "ticket-requester-email-error" : undefined}
          aria-invalid={Boolean(errors.requesterEmail)}
          aria-label="Email người yêu cầu"
          className={`${styles.textInput} ${errors.requesterEmail ? styles.hasError : ""}`}
          disabled={disabled}
          onChange={(event) => onChange("requesterEmail", event.target.value)}
          type="email"
          value={values.requesterEmail}
        />
        {errors.requesterEmail && <span id="ticket-requester-email-error" className={styles.fieldError}>{errors.requesterEmail}</span>}
      </label>

      <DropdownField
        className={styles.selectField}
        disabled={disabled}
        error={errors.source}
        label="Kênh tiếp nhận"
        onChange={(source) => onChange("source", source as TicketSource)}
        options={TICKET_CREATE_SOURCES.map((source) => ({ value: source, label: source }))}
        required
        value={values.source}
      />
    </div>
  </fieldset>
);
