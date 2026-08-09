import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";
import type { TicketCatalogAdapter } from "../adapters/TicketUiAdapters";
import type { ITicketProjectSlaCoverage } from "../adapters/TicketUiAdapters";
import type { ITicketTechnologyOption } from "../contracts/ITicketDependencyGateways";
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
  activeCustomerId?: number;
  activeProjectId?: number;
  includeTeamMembers?: boolean;
  mode?: "create" | "triage" | "assignment" | "idle";
}


export const useTicketFormCatalog = ({
  catalogAdapter,
  supportCustomers = [],
  supportProjects = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions,
  activeCustomerId,
  activeProjectId,
  includeTeamMembers = false,
  mode = "create",
}: IUseTicketFormCatalogOptions) => {
  const [customers, setCustomers] = React.useState<readonly ITicketCustomerOption[]>(supportCustomers);
  const [projects, setProjects] = React.useState<readonly ITicketScopeProjectOption[]>(supportProjects);
  const [devices, setDevices] = React.useState<readonly ITicketDeviceOption[]>(supportDevices);
  const [severities, setSeverities] = React.useState<readonly ITicketSeverityOption[]>(catalogAdapter ? [] : severityOptions);
  const [priorities, setPriorities] = React.useState<readonly ITicketPriorityOption[]>(priorityOptions);
  // Không dùng fallback hardcode: nếu có catalogAdapter thì khởi tạo rỗng, chờ load từ SharePoint
  const [ticketTypes, setTicketTypes] = React.useState<readonly ITicketTypeOption[]>(
    ticketTypeOptions ?? [],
  );
  const [technologies, setTechnologies] = React.useState<readonly ITicketTechnologyOption[]>([]);


  const [supportTeams, setSupportTeams] = React.useState<readonly { value: string; label: string }[]>([]);
  const [teamMembers, setTeamMembers] = React.useState<readonly {
    userId: string;
    userName: string;
    userEmail: string;
    activeTicketCount: number;
    waitingTicketCount: number;
    slaRiskCount: number;
    totalOpenTickets: number;
    teamId: number;
    isActive: boolean;
  }[]>([]);

  const [isLoadingProjects, setIsLoadingProjects] = React.useState(false);
  const [isLoadingDevices, setIsLoadingDevices] = React.useState(false);
  const [isLoadingSeverities, setIsLoadingSeverities] = React.useState(false);
  const [severityConfigurationIssues, setSeverityConfigurationIssues] = React.useState<ITicketProjectSlaCoverage["issues"]>([]);
  const [error, setError] = React.useState<string | undefined>();
  const [reloadToken, setReloadToken] = React.useState(0);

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
    if (!catalogAdapter && severityOptions.length > 0) setSeverities(severityOptions);
  }, [catalogAdapter, severityOptions]);

  React.useEffect(() => {
    if (priorityOptions.length > 0) setPriorities(priorityOptions);
  }, [priorityOptions]);

  React.useEffect(() => {
    if (ticketTypeOptions && ticketTypeOptions.length > 0) setTicketTypes(ticketTypeOptions);
  }, [ticketTypeOptions]);

  // Initial load via catalogAdapter
  React.useEffect(() => {
    if (!catalogAdapter || mode === "idle") return;
    let isMounted = true;
    setError(undefined);

    const reportError = (reason: unknown): void => {
      if (!isMounted) return;
      setError(toTicketUserMessage(reason, "Không thể tải danh mục dữ liệu phiếu yêu cầu."));
    };

    if (mode === "create" && customers.length === 0) {
      void catalogAdapter.loadCustomers().then((loaded) => {
        if (isMounted && loaded.length > 0) setCustomers(loaded);
      }).catch(reportError);
    }

    if (mode === "create" || mode === "triage") {
      void catalogAdapter.loadPriorities().then((loaded) => {
        if (isMounted && loaded.length > 0) setPriorities(loaded);
      }).catch(reportError);

      void catalogAdapter.loadTicketTypes().then((loaded) => {
        if (isMounted && loaded.length > 0) setTicketTypes(loaded);
      }).catch(reportError);
    }

    if (mode === "triage") {
      void catalogAdapter.loadTechnologies().then((loaded) => {
        if (isMounted) setTechnologies(loaded);
      }).catch(reportError);
    }

    if (mode === "create" || mode === "triage" || mode === "assignment") {
      void catalogAdapter.loadSupportTeams().then((loaded) => {
        if (isMounted && loaded.length > 0) setSupportTeams(loaded);
      }).catch(reportError);
    }

    if (mode === "assignment" && includeTeamMembers) {
      void catalogAdapter.loadTeamMembers().then((loaded) => {
        if (isMounted) setTeamMembers(loaded);
      }).catch(reportError);
    }

    return () => {
      isMounted = false;
    };
  }, [catalogAdapter, includeTeamMembers, mode, reloadToken]);

  // Severity is project-scoped by the real SLA mapping. Never expose the global
  // severity catalog as a selectable value in a SharePoint-backed TKT form.
  React.useEffect(() => {
    if (!catalogAdapter || (mode !== "create" && mode !== "triage")) return;
    let isMounted = true;
    setSeverities([]);
    setSeverityConfigurationIssues([]);
    if (!activeProjectId) {
      setIsLoadingSeverities(false);
      return () => {
        isMounted = false;
      };
    }

    setIsLoadingSeverities(true);
    void catalogAdapter.loadProjectSlaCoverage(activeProjectId).then((coverage) => {
      if (!isMounted) return;
      setSeverities(coverage.severities.map((severity) => ({
        id: severity.id,
        code: severity.code,
        label: severity.level || severity.code,
      })));
      setSeverityConfigurationIssues(coverage.issues);
      setIsLoadingSeverities(false);
    }).catch((reason: unknown) => {
      if (!isMounted) return;
      setSeverities([]);
      setSeverityConfigurationIssues([{
        code: "NoMapping",
        message: toTicketUserMessage(reason, "Không thể tải mức độ nghiêm trọng theo dự án."),
      }]);
      setIsLoadingSeverities(false);
      setError(toTicketUserMessage(reason, "Không thể tải mức độ nghiêm trọng theo dự án."));
    });

    return () => {
      isMounted = false;
    };
  }, [activeProjectId, catalogAdapter, mode, reloadToken]);

  // Project options are scoped to the currently selected customer.  Do not preload
  // every project and then rely on a stale initial form value for the cascade.
  React.useEffect(() => {
    if (!catalogAdapter || mode !== "create" || supportProjects.length > 0) return;
    let isMounted = true;

    if (!activeCustomerId) {
      setProjects([]);
      setIsLoadingProjects(false);
      return () => {
        isMounted = false;
      };
    }

    setProjects([]);
    setIsLoadingProjects(true);
    void catalogAdapter.loadProjects(activeCustomerId).then((loaded) => {
      if (isMounted) {
        setProjects(loaded);
        setIsLoadingProjects(false);
      }
    }).catch((reason: unknown) => {
      if (isMounted) {
        setIsLoadingProjects(false);
        setError(toTicketUserMessage(reason, "Không thể tải danh sách dự án hỗ trợ."));
      }
    });

    return () => {
      isMounted = false;
    };
  }, [activeCustomerId, catalogAdapter, mode, reloadToken, supportProjects.length]);

  // Load devices when activeProjectId changes
  React.useEffect(() => {
    if (!catalogAdapter || mode !== "create" || supportDevices.length > 0) return;
    let isMounted = true;

    if (!activeProjectId) {
      setDevices([]);
      setIsLoadingDevices(false);
      return () => {
        isMounted = false;
      };
    }

    setDevices([]);
    setIsLoadingDevices(true);
    void catalogAdapter.loadDevices(activeProjectId).then((loaded) => {
      if (isMounted) {
        if (loaded.length > 0) setDevices(loaded);
        setIsLoadingDevices(false);
      }
    }).catch((reason: unknown) => {
      if (isMounted) {
        setIsLoadingDevices(false);
        setError(toTicketUserMessage(reason, "Không thể tải danh sách thiết bị của dự án."));
      }
    });

    return () => {
      isMounted = false;
    };
  }, [catalogAdapter, activeProjectId, mode, reloadToken, supportDevices.length]);

  return {
    customers,
    projects,
    devices,
    severities,
    priorities,
    ticketTypes,
    technologies,
    supportTeams,
    teamMembers,
    isLoadingProjects,
    isLoadingDevices,
    isLoadingSeverities,
    severityConfigurationIssues,
    error,
    retry: () => {
      setError(undefined);
      setReloadToken((value) => value + 1);
    },
  };
};
