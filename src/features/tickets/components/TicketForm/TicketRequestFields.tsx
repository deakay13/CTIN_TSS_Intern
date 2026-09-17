import * as React from "react";

import { DropdownField } from "@core/ui/fields";
import { TICKET_CREATE_SOURCES } from "@features/supportCore";
import type { ITicketChannelOption } from "../../contracts/ITicketDependencyGateways";
import { TicketRequesterEmailField } from "./TicketRequesterEmailField";
import styles from "../../styles/TicketForm.module.scss";

export { TICKET_CREATE_SOURCES };

export interface ITicketRequestValues {
  summary: string;
  description: string;
  requesterName: string;
  requesterEmail: string;
  source: string;
  channelId?: number;
}

export type TicketRequestField = keyof ITicketRequestValues;

export interface ITicketRequestFieldsProps {
  values: ITicketRequestValues;
  errors: Partial<Record<TicketRequestField, string>>;
  disabled?: boolean;
  channels?: readonly ITicketChannelOption[];
  emailSuggestions?: readonly { email: string; displayName: string; customerCode?: string }[];
  onAddEmailSuggestion?(): void;
  onChange(field: TicketRequestField, value: string | number | undefined): void;
}

/** Requester and intake-channel fields. Does not resolve a requester identity. */
export const TicketRequestFields: React.FC<ITicketRequestFieldsProps> = ({
  values,
  errors,
  disabled,
  channels = [],
  emailSuggestions = [],
  onAddEmailSuggestion,
  onChange,
}) => {
  const requesterEmailOptions = React.useMemo(
    () => emailSuggestions.map((suggestion) => ({ email: suggestion.email, label: suggestion.displayName })),
    [emailSuggestions],
  );
  const selectedChannel = channels.find((channel) => channel.id === values.channelId)
    || channels.find((channel) => channel.code === values.source);
  const availableChannels = channels.length > 0
    ? channels
    : TICKET_CREATE_SOURCES.map((source, index) => ({ id: -(index + 1), code: source, label: source }));
  return (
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

      <TicketRequesterEmailField
        className={styles.selectField}
        disabled={disabled}
        error={errors.requesterEmail}
        onAddEmailSuggestion={onAddEmailSuggestion}
        onChange={(requesterEmail, selectedOption) => {
          onChange("requesterEmail", requesterEmail);
          if (selectedOption) {
            const suggestedName = selectedOption.label?.trim();
            if (suggestedName && suggestedName.toLowerCase() !== selectedOption.email.trim().toLowerCase()) {
              onChange("requesterName", suggestedName);
            }
          } else if (!requesterEmail) {
            const prevMatched = emailSuggestions.find(
              (item) => item.email.trim().toLowerCase() === values.requesterEmail.trim().toLowerCase(),
            );
            if (prevMatched && prevMatched.displayName && values.requesterName.trim() === prevMatched.displayName.trim()) {
              onChange("requesterName", "");
            }
          } else {
            const normalized = requesterEmail.trim().toLowerCase();
            const matched = emailSuggestions.find(
              (item) => item.email.trim().toLowerCase() === normalized,
            );
            if (matched && matched.displayName && matched.displayName.trim().toLowerCase() !== matched.email.trim().toLowerCase()) {
              if (!values.requesterName || !values.requesterName.trim()) {
                onChange("requesterName", matched.displayName.trim());
              }
            }
          }
        }}
        options={requesterEmailOptions}
        required={selectedChannel?.code === "Email"}
        value={values.requesterEmail}
      />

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

      <DropdownField
        className={styles.selectField}
        disabled={disabled}
        error={errors.source}
        label="Kênh tiếp nhận"
        onChange={(source) => {
          const channel = availableChannels.find((item) => item.code === source);
          onChange("source", source);
          onChange("channelId", channel && channel.id > 0 ? channel.id : undefined);
        }}
        options={availableChannels.map((channel) => ({ value: channel.code, label: channel.label }))}
        required
        value={values.source}
      />
    </div>
  </fieldset>
  );
};
