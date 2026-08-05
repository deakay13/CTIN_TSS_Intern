import * as React from "react";
import type { TicketCatalogAdapter } from "../adapters/TicketUiAdapters";
import type { ITicketCustomerOption, ITicketDeviceOption, ITicketScopeProjectOption } from "../components/TicketForm/TicketScopeFields";
import type { ITicketPriorityOption, ITicketSeverityOption, ITicketTypeOption } from "../components/TicketForm/TicketClassificationFields";

export interface IUseTicketFormCatalogOptions {
  catalogAdapter?: TicketCatalogAdapter;
  supportCustomers?: readonly ITicketCustomerOption[];
  supportProjects?: readonly ITicketScopeProjectOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  activeProjectId?: number;
}

const DEFAULT_TICKET_TYPES: readonly ITicketTypeOption[] = [
  { value: "Incident", label: "Sự cố (Incident)" },
  { value: "ServiceRequest", label: "Yêu cầu dịch vụ (Service Request)" },
  { value: "Maintenance", label: "Bảo trì (Maintenance)" },
];

export const useTicketFormCatalog = ({
  catalogAdapter,
  supportCustomers = [],
  supportProjects = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions,
  activeProjectId,
}: IUseTicketFormCatalogOptions) => {
  const [customers, setCustomers] = React.useState<readonly ITicketCustomerOption[]>(supportCustomers);
  const [projects, setProjects] = React.useState<readonly ITicketScopeProjectOption[]>(supportProjects);
  const [devices, setDevices] = React.useState<readonly ITicketDeviceOption[]>(supportDevices);
  const [severities, setSeverities] = React.useState<readonly ITicketSeverityOption[]>(severityOptions);
  const [priorities, setPriorities] = React.useState<readonly ITicketPriorityOption[]>(priorityOptions);
  const [ticketTypes, setTicketTypes] = React.useState<readonly ITicketTypeOption[]>(
    ticketTypeOptions || DEFAULT_TICKET_TYPES,
  );

  const [isLoadingProjects, setIsLoadingProjects] = React.useState(false);
  const [isLoadingDevices, setIsLoadingDevices] = React.useState(false);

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

  // Initial load via catalogAdapter
  React.useEffect(() => {
    if (!catalogAdapter) return;
    let isMounted = true;

    if (customers.length === 0) {
      void catalogAdapter.loadCustomers().then((loaded) => {
        if (isMounted && loaded.length > 0) setCustomers(loaded);
      });
    }

    if (projects.length === 0) {
      setIsLoadingProjects(true);
      void catalogAdapter.loadProjects(0).then((loaded) => {
        if (isMounted) {
          if (loaded.length > 0) setProjects(loaded);
          setIsLoadingProjects(false);
        }
      });
    }

    if (devices.length === 0) {
      setIsLoadingDevices(true);
      void catalogAdapter.loadDevices(0).then((loaded) => {
        if (isMounted) {
          if (loaded.length > 0) setDevices(loaded);
          setIsLoadingDevices(false);
        }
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

  // Load devices when activeProjectId changes
  React.useEffect(() => {
    if (!catalogAdapter || !activeProjectId) return;
    let isMounted = true;

    setIsLoadingDevices(true);
    void catalogAdapter.loadDevices(activeProjectId).then((loaded) => {
      if (isMounted) {
        if (loaded.length > 0) setDevices(loaded);
        setIsLoadingDevices(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [catalogAdapter, activeProjectId]);

  return {
    customers,
    projects,
    devices,
    severities,
    priorities,
    ticketTypes,
    isLoadingProjects,
    isLoadingDevices,
  };
};
