import * as React from "react";

import { type TicketSeverity, type TicketSource } from "@features/supportCore";
import { TicketClassificationFields, type ITicketClassificationValues, type ITicketPriorityOption, type ITicketSeverityOption } from "./TicketClassificationFields";
import { TicketRequestFields, type ITicketRequestValues } from "./TicketRequestFields";
import { TicketScopeFields, type ITicketCustomerOption, type ITicketDeviceOption, type ITicketScopeProjectOption, type ITicketScopeValues } from "./TicketScopeFields";
import styles from "./TicketForm.module.scss";

export type { ITicketCustomerOption, ITicketDeviceOption } from "./TicketScopeFields";
export type { ITicketPriorityOption, ITicketSeverityOption } from "./TicketClassificationFields";

export interface ITicketFormValues {
  summary: string;
  description?: string;
  requesterEmail: string;
  source: TicketSource;
  customerId?: number;
  supportProjectId?: number;
  deviceId?: number;
  serial?: string;
  severityId?: number;
  priority?: string;
  /** Transitional compatibility for the legacy data source until the canonical contract is merged. */
  severity?: TicketSeverity;
}

export type ITicketSupportProjectOption = ITicketScopeProjectOption;

export interface ITicketFormProps {
  initialValues: ITicketFormValues;
  supportProjects: readonly ITicketSupportProjectOption[];
  supportCustomers?: readonly ITicketCustomerOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  isSubmitting?: boolean;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
}

type TicketFormField = keyof ITicketFormValues;
type TicketFormErrors = Partial<Record<TicketFormField, string>>;

const REQUESTER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (values: ITicketFormValues): TicketFormErrors => {
  const errors: TicketFormErrors = {};
  if (!values.summary.trim()) errors.summary = "Vui lòng nhập tóm tắt yêu cầu.";
  if (!values.description.trim()) errors.description = "Vui lòng nhập mô tả yêu cầu.";
  if (!values.requesterEmail.trim()) errors.requesterEmail = "Vui lòng nhập email người yêu cầu.";
  else if (!REQUESTER_EMAIL_PATTERN.test(values.requesterEmail.trim())) errors.requesterEmail = "Email người yêu cầu không đúng định dạng.";
  if (!values.source) errors.source = "Vui lòng chọn kênh tiếp nhận.";
  if (values.customerId === undefined) errors.customerId = "Vui lòng chọn Customer.";
  if (values.supportProjectId === undefined) errors.supportProjectId = "Vui lòng chọn Project.";
  if (values.severityId === undefined) errors.severityId = "Vui lòng chọn Severity từ danh sách cấu hình.";
  if (!values.priority) errors.priority = "Vui lòng chọn Priority.";
  return errors;
};

export const TicketForm: React.FC<ITicketFormProps> = ({
  initialValues,
  supportProjects,
  supportCustomers = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  isSubmitting,
  onSubmit,
}) => {
  const [values, setValues] = React.useState<ITicketFormValues>(() => ({
    ...initialValues,
    description: initialValues.description || "",
    serial: initialValues.serial || "",
  }));
  const [errors, setErrors] = React.useState<TicketFormErrors>({});

  const update = <TKey extends TicketFormField>(key: TKey, value: ITicketFormValues[TKey]): void => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleScopeChange = (field: keyof ITicketScopeValues, value: number | string | undefined): void => {
    if (field === "customerId") {
      setValues((current) => ({ ...current, customerId: value as number | undefined, supportProjectId: undefined, deviceId: undefined }));
      setErrors((current) => ({ ...current, customerId: undefined, supportProjectId: "Vui lòng chọn Project." }));
      return;
    }
    update(field, value as ITicketFormValues[typeof field]);
  };

  const submit = (): void => {
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    // Keep the legacy severity value only for old initial-value callers; never
    // forward it as a string in the create-ticket payload.
    const { severity: _legacySeverity, ...createValues } = values;
    void onSubmit(createValues);
  };

  const requestValues: ITicketRequestValues = {
    summary: values.summary,
    description: values.description || "",
    requesterEmail: values.requesterEmail,
    source: values.source,
  };
  const scopeValues: ITicketScopeValues = {
    customerId: values.customerId,
    supportProjectId: values.supportProjectId,
    deviceId: values.deviceId,
    serial: values.serial || "",
  };
  const classificationValues: ITicketClassificationValues = {
    severityId: values.severityId,
    priority: values.priority,
  };

  return (
    <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {Object.keys(errors).length > 0 && (
        <div className={styles.validationSummary} role="alert" aria-live="assertive">
          <strong>Vui lòng kiểm tra lại thông tin yêu cầu.</strong>
          <ul>{Object.entries(errors).filter(([, message]) => Boolean(message)).map(([field, message]) => <li key={field}>{message}</li>)}</ul>
        </div>
      )}
      <TicketRequestFields
        values={requestValues}
        errors={errors}
        disabled={isSubmitting}
        onChange={(field, value) => update(field, value as ITicketFormValues[typeof field])}
      />
      <TicketScopeFields
        values={scopeValues}
        errors={errors}
        customers={supportCustomers}
        projects={supportProjects}
        devices={supportDevices}
        disabled={isSubmitting}
        onChange={handleScopeChange}
      />
      <TicketClassificationFields
        values={classificationValues}
        errors={errors}
        severities={severityOptions}
        priorities={priorityOptions}
        disabled={isSubmitting}
        onChange={(field, value) => update(field, value as ITicketFormValues[typeof field])}
      />
      <div className={styles.actions}>
        <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Đang tạo Ticket..." : "Tạo Ticket"}</button>
      </div>
    </form>
  );
};
