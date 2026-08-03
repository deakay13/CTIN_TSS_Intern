import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type TicketSeverity, type TicketSource } from "@features/supportCore";
import {
  TicketClassificationFields,
  type ITicketPriorityOption,
  type ITicketSeverityOption,
  type ITicketTypeOption,
} from "./TicketClassificationFields";
import { TicketRequestFields, type ITicketRequestValues } from "./TicketRequestFields";
import {
  TicketScopeFields,
  type ITicketCustomerOption,
  type ITicketDeviceOption,
  type ITicketScopeProjectOption,
  type ITicketScopeValues,
} from "./TicketScopeFields";
import { validateTicketForm, type TicketFormErrors, type TicketFormField } from "./TicketFormValidation";
import styles from "./TicketForm.module.scss";

export type { ITicketCustomerOption, ITicketDeviceOption } from "./TicketScopeFields";
export type {
  ITicketPriorityOption,
  ITicketSeverityOption,
  ITicketTypeOption,
} from "./TicketClassificationFields";

export interface ITicketFormValues {
  summary: string;
  description?: string;
  requesterName?: string;
  requesterEmail: string;
  source: TicketSource;
  ticketType?: string;
  customerId?: number;
  supportProjectId?: number;
  deviceId?: number;
  serial?: string;
  severityId?: number;
  priority?: string;
  /** Transitional compatibility; never pass legacy Severity as a create payload field. */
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
  ticketTypeOptions?: readonly ITicketTypeOption[];
  isSubmitting?: boolean;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
}

const DEFAULT_TICKET_TYPES: readonly ITicketTypeOption[] = [
  { value: "Incident", label: "Sự cố (Incident)" },
  { value: "ServiceRequest", label: "Yêu cầu dịch vụ (Service Request)" },
];

export const TicketForm: React.FC<ITicketFormProps> = ({
  initialValues,
  supportProjects,
  supportCustomers = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions = DEFAULT_TICKET_TYPES,
  isSubmitting,
  onSubmit,
}) => {
  const [values, setValues] = React.useState<ITicketFormValues>(() => ({
    ...initialValues,
    description: initialValues.description || "",
    requesterName: initialValues.requesterName || "",
    serial: initialValues.serial || "",
    ticketType: initialValues.ticketType || "",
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
      setValues((current) => ({
        ...current,
        customerId: value as number | undefined,
        supportProjectId: undefined,
        deviceId: undefined,
        serial: "",
      }));
      return;
    }
    if (field === "supportProjectId") {
      setValues((current) => ({
        ...current,
        supportProjectId: value as number | undefined,
        deviceId: undefined,
        serial: "",
      }));
      return;
    }
    update(field, value as ITicketFormValues[typeof field]);
  };

  const submit = (): void => {
    const nextErrors = validateTicketForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const { severity: _legacySeverity, requesterName, ...createValues } = values;
    void onSubmit({
      ...createValues,
      ...(requesterName?.trim() ? { requesterName: requesterName.trim() } : {}),
    });
  };

  const requestValues: ITicketRequestValues = {
    summary: values.summary,
    description: values.description || "",
    requesterName: values.requesterName || "",
    requesterEmail: values.requesterEmail,
    source: values.source,
  };

  return (
    <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {Object.keys(errors).length > 0 && (
        <div className={styles.validationSummary} role="alert" aria-live="assertive">
          <InlineAlert type="error" message="Vui lòng kiểm tra lại thông tin yêu cầu." />
          <ul>{Object.values(errors).filter(Boolean).map((message) => <li key={message}>{message}</li>)}</ul>
        </div>
      )}
      <TicketRequestFields
        disabled={isSubmitting}
        errors={errors}
        onChange={(field, value) => update(field, value as ITicketFormValues[typeof field])}
        values={requestValues}
      />
      <TicketScopeFields
        customers={supportCustomers}
        devices={supportDevices}
        disabled={isSubmitting}
        errors={errors}
        onChange={handleScopeChange}
        projects={supportProjects}
        values={{
          customerId: values.customerId,
          supportProjectId: values.supportProjectId,
          deviceId: values.deviceId,
          serial: values.serial || "",
        }}
      />
      <TicketClassificationFields
        disabled={isSubmitting}
        errors={errors}
        onChange={(field, value) => update(field, value as ITicketFormValues[typeof field])}
        priorities={priorityOptions}
        severities={severityOptions}
        ticketTypes={ticketTypeOptions}
        values={{ severityId: values.severityId, priority: values.priority, ticketType: values.ticketType }}
      />
      <div className={styles.actions}>
        <ActionButton
          buttonType="submit"
          disabled={isSubmitting}
          iconName="Add"
          label="Tạo phiếu yêu cầu"
          loading={isSubmitting}
          onClick={submit}
          size="medium"
          variant="full"
        />
      </div>
    </form>
  );
};
