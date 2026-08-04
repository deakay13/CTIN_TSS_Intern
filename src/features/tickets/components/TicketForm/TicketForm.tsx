import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import { type TicketSeverity, type TicketSource } from "@features/supportCore";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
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
  projectId?: number;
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
  supportProjects?: readonly ITicketSupportProjectOption[];
  supportCustomers?: readonly ITicketCustomerOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  catalogAdapter?: TicketCatalogAdapter;
  isSubmitting?: boolean;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
}

const DEFAULT_TICKET_TYPES: readonly ITicketTypeOption[] = [
  { value: "Incident", label: "Sự cố (Incident)" },
  { value: "ServiceRequest", label: "Yêu cầu dịch vụ (Service Request)" },
  { value: "Maintenance", label: "Bảo trì (Maintenance)" },
];

export const TicketForm: React.FC<ITicketFormProps> = ({
  initialValues,
  supportProjects = [],
  supportCustomers = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions,
  catalogAdapter,
  isSubmitting,
  onSubmit,
}) => {
  const [values, setValues] = React.useState<ITicketFormValues>(() => ({
    ...initialValues,
    description: initialValues.description || "",
    requesterName: initialValues.requesterName || "",
    serial: initialValues.serial || "",
    ticketType: initialValues.ticketType || "",
    supportProjectId: initialValues.supportProjectId ?? initialValues.projectId,
    projectId: initialValues.projectId ?? initialValues.supportProjectId,
  }));
  const [errors, setErrors] = React.useState<TicketFormErrors>({});

  // Dynamic catalog state if catalogAdapter is supplied
  const [customers, setCustomers] = React.useState<readonly ITicketCustomerOption[]>(supportCustomers);
  const [projects, setProjects] = React.useState<readonly ITicketSupportProjectOption[]>(supportProjects);
  const [devices, setDevices] = React.useState<readonly ITicketDeviceOption[]>(supportDevices);
  const [severities, setSeverities] = React.useState<readonly ITicketSeverityOption[]>(severityOptions);
  const [priorities, setPriorities] = React.useState<readonly ITicketPriorityOption[]>(priorityOptions);
  const [ticketTypes, setTicketTypes] = React.useState<readonly ITicketTypeOption[]>(
    ticketTypeOptions || DEFAULT_TICKET_TYPES,
  );

  // Sync prop changes
  React.useEffect(() => {
    if (supportCustomers.length > 0) setCustomers(supportCustomers);
  }, [supportCustomers]);

  React.useEffect(() => {
    if (supportProjects.length > 0) setProjects(supportProjects);
  }, [supportProjects]);

  React.useEffect(() => {
    if (supportDevices.length > 0) setDevices(supportDevices);
  }, [supportDevices]);

  React.useEffect(() => {
    if (severityOptions.length > 0) setSeverities(severityOptions);
  }, [severityOptions]);

  React.useEffect(() => {
    if (priorityOptions.length > 0) setPriorities(priorityOptions);
  }, [priorityOptions]);

  React.useEffect(() => {
    if (ticketTypeOptions && ticketTypeOptions.length > 0) setTicketTypes(ticketTypeOptions);
  }, [ticketTypeOptions]);

  // Load catalog options if missing and catalogAdapter is provided
  React.useEffect(() => {
    if (!catalogAdapter) return;
    let isMounted = true;

    if (customers.length === 0) {
      void catalogAdapter.loadCustomers().then((loaded) => {
        if (isMounted && loaded.length > 0) setCustomers(loaded);
      });
    }

    if (projects.length === 0) {
      void catalogAdapter.loadProjects(0).then((loaded) => {
        if (isMounted && loaded.length > 0) setProjects(loaded);
      });
    }

    if (devices.length === 0) {
      void catalogAdapter.loadDevices(0).then((loaded) => {
        if (isMounted && loaded.length > 0) setDevices(loaded);
      });
    }

    if (severities.length === 0) {
      void catalogAdapter.loadSeverities().then((loaded) => {
        if (isMounted && loaded.length > 0) setSeverities(loaded);
      });
    }

    if (priorities.length === 0) {
      void catalogAdapter.loadPriorities().then((loaded) => {
        if (isMounted && loaded.length > 0) setPriorities(loaded);
      });
    }

    if (!ticketTypeOptions || ticketTypeOptions.length === 0) {
      void catalogAdapter.loadTicketTypes().then((loaded) => {
        if (isMounted && loaded.length > 0) setTicketTypes(loaded);
      });
    }

    return () => {
      isMounted = false;
    };
  }, [catalogAdapter]);

  // Load devices when supportProjectId changes
  const activeProjectId = values.supportProjectId ?? values.projectId;
  React.useEffect(() => {
    if (!catalogAdapter) return;
    let isMounted = true;

    void catalogAdapter.loadDevices(activeProjectId || 0).then((loaded) => {
      if (isMounted && loaded.length > 0) setDevices(loaded);
    });

    return () => {
      isMounted = false;
    };
  }, [catalogAdapter, activeProjectId]);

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
      const custId = value as number | undefined;
      setValues((current) => ({
        ...current,
        customerId: custId,
        supportProjectId: undefined,
        projectId: undefined,
        deviceId: undefined,
        serial: "",
      }));
      return;
    }
    if (field === "supportProjectId" || field === "projectId") {
      const projId = value as number | undefined;
      const foundProj = projects.find((p) => p.id === projId);
      const autoCustId = foundProj?.customerId;
      setValues((current) => ({
        ...current,
        supportProjectId: projId,
        projectId: projId,
        ...(autoCustId ? { customerId: autoCustId } : {}),
        deviceId: undefined,
        serial: "",
      }));
      return;
    }
    if (field === "deviceId") {
      const devId = value as number | undefined;
      const foundDev = devices.find((d) => d.id === devId);
      const autoProjId = foundDev?.supportProjectId;
      const devSerial = foundDev?.serial || foundDev?.serialNumber;
      setValues((current) => ({
        ...current,
        deviceId: devId,
        ...(devSerial ? { serial: devSerial } : {}),
        ...(autoProjId ? { supportProjectId: autoProjId, projectId: autoProjId } : {}),
      }));
      return;
    }
    if (field === "serial") {
      const serialVal = (value as string) || "";
      const foundDev = devices.find((d) => (d.serial || d.serialNumber) === serialVal);
      const autoDevId = foundDev?.id;
      const autoProjId = foundDev?.supportProjectId;
      const foundProj = autoProjId ? projects.find((p) => p.id === autoProjId) : undefined;
      const autoCustId = foundProj?.customerId;
      setValues((current) => ({
        ...current,
        serial: serialVal,
        ...(autoDevId ? { deviceId: autoDevId } : {}),
        ...(autoProjId ? { supportProjectId: autoProjId, projectId: autoProjId } : {}),
        ...(autoCustId ? { customerId: autoCustId } : {}),
      }));
      return;
    }
    update(field as TicketFormField, value as ITicketFormValues[TicketFormField]);
  };

  const submit = (): void => {
    const nextErrors = validateTicketForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const { severity: _legacySeverity, requesterName, ...createValues } = values;
    const projId = values.supportProjectId ?? values.projectId;
    void onSubmit({
      ...createValues,
      supportProjectId: projId,
      projectId: projId,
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
        customers={customers}
        devices={devices}
        disabled={isSubmitting}
        errors={errors}
        onChange={handleScopeChange}
        projects={projects}
        values={{
          customerId: values.customerId,
          supportProjectId: values.supportProjectId ?? values.projectId,
          deviceId: values.deviceId,
          serial: values.serial || "",
        }}
      />
      <TicketClassificationFields
        disabled={isSubmitting}
        errors={errors}
        onChange={(field, value) => update(field, value as ITicketFormValues[typeof field])}
        priorities={priorities}
        severities={severities}
        ticketTypes={ticketTypes}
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
