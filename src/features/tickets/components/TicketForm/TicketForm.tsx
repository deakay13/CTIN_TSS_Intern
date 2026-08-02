import * as React from "react";

import { DropdownField } from "@core/ui/fields";

import { TICKET_SEVERITIES, TICKET_SOURCES, type TicketSeverity, type TicketSource } from "@features/supportCore";
import styles from "./TicketForm.module.scss";

export interface ITicketFormValues {
  summary: string;
  requesterEmail: string;
  source: TicketSource;
  severity: TicketSeverity;
  supportProjectId: number | undefined;
}

export interface ITicketSupportProjectOption {
  id: number;
  label: string;
}

export interface ITicketFormProps {
  initialValues: ITicketFormValues;
  supportProjects: readonly ITicketSupportProjectOption[];
  isSubmitting?: boolean;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
}

type TicketFormField = keyof ITicketFormValues;
type TicketFormErrors = Partial<Record<TicketFormField, string>>;

const REQUESTER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (values: ITicketFormValues): TicketFormErrors => {
  const errors: TicketFormErrors = {};

  if (!values.summary.trim()) {
    errors.summary = "Vui lòng nhập tóm tắt yêu cầu.";
  }
  if (!values.requesterEmail.trim()) {
    errors.requesterEmail = "Vui lòng nhập email người yêu cầu.";
  } else if (!REQUESTER_EMAIL_PATTERN.test(values.requesterEmail.trim())) {
    errors.requesterEmail = "Email người yêu cầu không đúng định dạng.";
  }
  if (!values.source) {
    errors.source = "Vui lòng chọn kênh tiếp nhận.";
  }
  if (!values.severity) {
    errors.severity = "Vui lòng chọn mức độ ảnh hưởng.";
  }
  if (values.supportProjectId === undefined) {
    errors.supportProjectId = "Vui lòng chọn dự án hỗ trợ.";
  }

  return errors;
};

export const TicketForm: React.FC<ITicketFormProps> = ({
  initialValues,
  supportProjects,
  isSubmitting,
  onSubmit,
}) => {
  const [values, setValues] = React.useState<ITicketFormValues>(initialValues);
  const [errors, setErrors] = React.useState<TicketFormErrors>({});
  const supportProjectOptions = React.useMemo(
    () => supportProjects.map((project) => ({ value: String(project.id), label: project.label })),
    [supportProjects],
  );

  const update = <TKey extends TicketFormField>(key: TKey, value: ITicketFormValues[TKey]): void => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const submit = (): void => {
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    void onSubmit(values);
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {Object.keys(errors).length > 0 && (
        <div className={styles.validationSummary} role="alert" aria-live="assertive">
          <strong>Vui lòng kiểm tra lại thông tin yêu cầu.</strong>
          <ul>
            {Object.entries(errors).map(([field, message]) => <li key={field}>{message}</li>)}
          </ul>
        </div>
      )}

      <fieldset className={styles.section} disabled={isSubmitting}>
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
              onChange={(event) => update("summary", event.target.value)}
            />
            {errors.summary && <span id="ticket-summary-error" className={styles.fieldError}>{errors.summary}</span>}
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
              onChange={(event) => update("requesterEmail", event.target.value)}
            />
            {errors.requesterEmail && <span id="ticket-requester-email-error" className={styles.fieldError}>{errors.requesterEmail}</span>}
          </label>
          <DropdownField
            className={styles.selectField}
            label="Kênh tiếp nhận"
            required
            value={values.source}
            options={TICKET_SOURCES.map((source) => ({ value: source, label: source }))}
            error={errors.source}
            onChange={(source) => update("source", source as TicketSource)}
          />
        </div>
      </fieldset>

      <fieldset className={styles.section} disabled={isSubmitting}>
        <legend>Phạm vi và mức độ xử lý</legend>
        <p className={styles.helper}>Dự án được sử dụng để kiểm tra phạm vi service trước khi tạo Ticket.</p>
        <div className={styles.grid}>
          <DropdownField
            className={styles.selectField}
            label="Mức độ ảnh hưởng"
            required
            value={values.severity}
            options={TICKET_SEVERITIES.map((severity) => ({ value: severity, label: severity }))}
            error={errors.severity}
            onChange={(severity) => update("severity", severity as TicketSeverity)}
          />
          <DropdownField
            className={styles.selectField}
            label="Dự án hỗ trợ"
            required
            value={values.supportProjectId === undefined ? "" : String(values.supportProjectId)}
            placeholder="Chọn dự án hỗ trợ"
            options={supportProjectOptions}
            error={errors.supportProjectId}
            onChange={(projectId) => update("supportProjectId", projectId ? Number(projectId) : undefined)}
          />
        </div>
      </fieldset>

      <div className={styles.actions}>
        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Đang tạo Ticket..." : "Tạo Ticket"}
        </button>
      </div>
    </form>
  );
};
