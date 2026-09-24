import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";
import type { ITicketSerialResolution, TicketCatalogAdapter } from "../adapters/TicketUiAdapters";
import type { ITicketCustomerOption, ITicketDeviceOption, ITicketScopeProjectOption } from "../components/TicketForm/TicketScopeFields";
import type { ITicketPriorityOption, ITicketSeverityOption, ITicketTypeOption } from "../components/TicketForm/TicketClassificationFields";
import type { ITicketChannelOption } from "../contracts/ITicketDependencyGateways";

export interface IUseTicketFormCatalogOptions {
  catalogAdapter?: TicketCatalogAdapter;
  supportCustomers?: readonly ITicketCustomerOption[];
  supportProjects?: readonly ITicketScopeProjectOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  channelOptions?: readonly ITicketChannelOption[];
  activeCustomerId?: number;
  activeProjectId?: number;
  /** Triage of an OutOfScope ticket uses the published global SLA severity catalog. */
  isOutOfScope?: boolean;
  includeTeamMembers?: boolean;
  mode?: "create" | "triage" | "assignment" | "idle";
  /** A new panel opening/ticket starts a fresh catalog load. */
  requestKey?: string;
}

const normalizeDeviceSearchText = (value: string): string => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d")
  .replace(/Đ/g, "D")
  .toLowerCase()
  .trim();

const EMPTY_TICKET_DEVICE_OPTIONS: readonly ITicketDeviceOption[] = [];
const CATALOG_LOAD_TIMEOUT_MS = 30000;

export const useTicketFormCatalog = ({
  catalogAdapter,
  supportCustomers = [],
  supportProjects = [],
  supportDevices = EMPTY_TICKET_DEVICE_OPTIONS,
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions,
  channelOptions = [],
  activeCustomerId,
  activeProjectId,
  isOutOfScope = false,
  includeTeamMembers = false,
  mode = "create",
  requestKey,
}: IUseTicketFormCatalogOptions) => {
  const [customers, setCustomers] = React.useState<readonly ITicketCustomerOption[]>(supportCustomers);
  const [emailSuggestions, setEmailSuggestions] = React.useState<readonly { email: string; displayName: string; customerCode?: string }[]>([]);
  const [projects, setProjects] = React.useState<readonly ITicketScopeProjectOption[]>(supportProjects);
  const [serialProjects, setSerialProjects] = React.useState<readonly ITicketScopeProjectOption[]>([]);
  const [devices, setDevices] = React.useState<readonly ITicketDeviceOption[]>(supportDevices);
  const [severities, setSeverities] = React.useState<readonly ITicketSeverityOption[]>(catalogAdapter ? [] : severityOptions);
  const [priorities, setPriorities] = React.useState<readonly ITicketPriorityOption[]>(priorityOptions);
  // Không dùng fallback hardcode: nếu có catalogAdapter thì khởi tạo rỗng, chờ load từ SharePoint
  const [ticketTypes, setTicketTypes] = React.useState<readonly ITicketTypeOption[]>(
    ticketTypeOptions ?? [],
  );
  const [channels, setChannels] = React.useState<readonly ITicketChannelOption[]>(channelOptions);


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

  const [isLoadingProjects, setIsLoadingProjects] = React.useState(Boolean(catalogAdapter && activeCustomerId));
  const [isLoadingSeverities, setIsLoadingSeverities] = React.useState(
    Boolean(catalogAdapter && (activeProjectId || (mode === "triage" && isOutOfScope)) && (mode === "create" || mode === "triage")),
  );
  const [preferredSeverityId, setPreferredSeverityId] = React.useState<number | undefined>();
  const [severityConfigurationMessage, setSeverityConfigurationMessage] = React.useState<string | undefined>();
  const [error, setError] = React.useState<string | undefined>();
  const [reloadToken, setReloadToken] = React.useState(0);
  const catalogRequestKey = JSON.stringify([mode, requestKey, reloadToken]);
  const [catalogLoad, setCatalogLoad] = React.useState<{
    key: string; adapter: TicketCatalogAdapter | undefined; pending: boolean;
  }>();
  const isLoadingCatalog = Boolean(catalogAdapter && mode !== "idle" && (
    catalogLoad?.key !== catalogRequestKey || catalogLoad?.adapter !== catalogAdapter || catalogLoad?.pending
  ));
  const needsSeverities = mode === "create" || mode === "triage";
  const needsProjects = mode !== "idle" && supportProjects.length === 0
    && Boolean(activeCustomerId || (mode === "create" && catalogAdapter?.loadProjects));
  const isLoading = Boolean(catalogAdapter && mode !== "idle" && (
    isLoadingCatalog || (needsProjects && isLoadingProjects) || (needsSeverities && isLoadingSeverities)
  ));
  const [loadTimeout, setLoadTimeout] = React.useState<{
    key: string; adapter: TicketCatalogAdapter | undefined;
  }>();
  const hasLoadTimeout = isLoading && loadTimeout?.key === catalogRequestKey
    && loadTimeout?.adapter === catalogAdapter;

  React.useEffect(() => {
    setLoadTimeout(undefined);
    if (!isLoading) return;
    const timeoutId = setTimeout(() => {
      setLoadTimeout({ key: catalogRequestKey, adapter: catalogAdapter });
    }, CATALOG_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timeoutId);
  }, [catalogAdapter, catalogRequestKey, isLoading]);
  const activeProjectIdRef = React.useRef(activeProjectId);
  activeProjectIdRef.current = activeProjectId;

  const availableProjects = React.useMemo(() => {
    const byId = new Map<number, ITicketScopeProjectOption>();
    projects.forEach((project) => byId.set(project.id, project));
    serialProjects.forEach((project) => byId.set(project.id, project));
    return Array.from(byId.values());
  }, [projects, serialProjects]);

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

  React.useEffect(() => {
    if (channelOptions.length > 0) setChannels(channelOptions);
  }, [channelOptions]);

  // Initial load via catalogAdapter
  React.useEffect(() => {
    if (!catalogAdapter || mode === "idle") return;
    let isMounted = true;
    setError(undefined);
    setCatalogLoad({ key: catalogRequestKey, adapter: catalogAdapter, pending: true });
    const requests: Promise<unknown>[] = [];

    const reportError = (reason: unknown): void => {
      if (!isMounted) return;
      setError(toTicketUserMessage(reason, "Không thể tải danh mục dữ liệu phiếu yêu cầu."));
    };

    if ((mode === "create" || mode === "triage" || mode === "assignment") && customers.length === 0) {
      requests.push(catalogAdapter.loadCustomers().then((loaded) => {
        if (isMounted && loaded.length > 0) setCustomers(loaded);
      }).catch(reportError));
    }

    if (mode === "create" && emailSuggestions.length === 0) {
      const loadEmailSuggestions = (catalogAdapter as TicketCatalogAdapter & {
        loadRequesterEmailSuggestions?: TicketCatalogAdapter["loadRequesterEmailSuggestions"];
      }).loadRequesterEmailSuggestions;
      if (loadEmailSuggestions) requests.push(loadEmailSuggestions.call(catalogAdapter).then((loaded: readonly { email: string; displayName: string; customerCode?: string }[]) => {
        if (isMounted && loaded.length > 0) setEmailSuggestions(loaded);
      }).catch(reportError));
    }

    if (mode === "create" || mode === "triage") {
      if (mode === "create") {
        const loadChannels = (catalogAdapter as TicketCatalogAdapter & {
          loadTicketChannels?: TicketCatalogAdapter["loadTicketChannels"];
        }).loadTicketChannels;
        if (loadChannels) requests.push(loadChannels.call(catalogAdapter).then((loaded: readonly ITicketChannelOption[]) => {
          if (loaded.length === 0) {
            throw new Error("Danh mục Kênh tiếp nhận chưa có kênh nào đang áp dụng.");
          }
          if (isMounted) setChannels(loaded);
        }).catch(reportError));
      }
      requests.push(catalogAdapter.loadPriorities().then((loaded) => {
        if (isMounted && loaded.length > 0) setPriorities(loaded);
      }).catch(reportError));

      requests.push(catalogAdapter.loadTicketTypes().then((loaded) => {
        if (isMounted && loaded.length > 0) setTicketTypes(loaded);
      }).catch(reportError));
    }

    if (mode === "create" || mode === "triage" || mode === "assignment") {
      const loadSupportTeams = (catalogAdapter as Partial<TicketCatalogAdapter>).loadSupportTeams;
      if (loadSupportTeams) requests.push(loadSupportTeams.call(catalogAdapter).then((loaded: readonly { value: string; label: string }[]) => {
        if (isMounted && loaded.length > 0) setSupportTeams(loaded);
      }).catch(reportError));
    }

    if ((mode === "create" || mode === "assignment") && includeTeamMembers) {
      const loadTeamMembers = (catalogAdapter as Partial<TicketCatalogAdapter>).loadTeamMembers;
      if (loadTeamMembers) requests.push(loadTeamMembers.call(catalogAdapter).then((loaded: typeof teamMembers) => {
        if (isMounted) setTeamMembers(loaded);
      }).catch(reportError));
    }

    void Promise.all(requests).then(() => {
      if (isMounted) setCatalogLoad({ key: catalogRequestKey, adapter: catalogAdapter, pending: false });
    });

    return () => {
      isMounted = false;
    };
  }, [catalogAdapter, includeTeamMembers, mode, reloadToken, requestKey]);

  // Create and in-scope Triage may only select severities covered by an effective
  // SLA mapping of the ticket's current Project. OutOfScope Triage deliberately
  // uses the global catalog because it has no Project mapping to inspect.
  React.useEffect(() => {
    if (!catalogAdapter || !needsSeverities) {
      setIsLoadingSeverities(false);
      return;
    }
    let isMounted = true;

    setSeverities([]);
    setPreferredSeverityId(undefined);
    setSeverityConfigurationMessage(undefined);

    if (mode === "triage" && isOutOfScope) {
      setIsLoadingSeverities(true);
      void catalogAdapter.loadSeverities().then((loaded) => {
        if (!isMounted) return;
        setSeverities(loaded);
      }).catch((reason: unknown) => {
        if (!isMounted) return;
        setError(toTicketUserMessage(reason, "Không thể tải danh mục mức độ nghiêm trọng cho SLA Ngoài phạm vi."));
      }).finally(() => {
        if (isMounted) setIsLoadingSeverities(false);
      });
      return () => { isMounted = false; };
    }

    if (!activeProjectId) {
      setIsLoadingSeverities(false);
      return () => { isMounted = false; };
    }

    setIsLoadingSeverities(true);
    void catalogAdapter.loadProjectSlaCoverage(activeProjectId).then((coverage) => {
      if (!isMounted) return;
      const loadedSeverities = coverage.severities.map((severity) => ({
        id: severity.id,
        code: severity.code,
        label: severity.level || severity.code,
      }));
      setPreferredSeverityId(
        coverage.preferredSeverityId
          ?? coverage.defaultSeverityId
          ?? (coverage.severities.length === 1 ? coverage.severities[0].id : undefined),
      );
      setSeverities(loadedSeverities);
      setSeverityConfigurationMessage(
        loadedSeverities.length === 0
          ? "Dự án chưa được áp dụng chính sách SLA nào."
          : undefined,
      );
    }).catch((reason: unknown) => {
      if (!isMounted) return;
      setError(toTicketUserMessage(reason, "Không thể tải mức độ nghiêm trọng theo cấu hình SLA của dự án."));
    }).finally(() => {
      if (isMounted) setIsLoadingSeverities(false);
    });

    return () => { isMounted = false; };
  }, [activeProjectId, catalogAdapter, isOutOfScope, mode, needsSeverities, reloadToken, requestKey]);

  // Project options are scoped to the currently selected customer.  Do not preload
  // every project and then rely on a stale initial form value for the cascade.
  React.useEffect(() => {
    if (!catalogAdapter || !needsProjects) {
      if (catalogAdapter && mode !== "idle" && supportProjects.length === 0 && !activeCustomerId) setProjects([]);
      setIsLoadingProjects(false);
      return;
    }
    let isMounted = true;

    if (!activeCustomerId) {
      // OutOfScope SN tickets may choose an existing Project. Load a bounded
      // first page through the adapter's global-project seam instead of
      // requiring a Customer first.
      if (mode === "create" && catalogAdapter.loadProjects) {
        setIsLoadingProjects(true);
        void catalogAdapter.loadProjects().then((loaded) => {
          if (isMounted) {
            setProjects(loaded);
            setIsLoadingProjects(false);
          }
        }).catch((reason: unknown) => {
          if (isMounted) {
            setIsLoadingProjects(false);
            setError(toTicketUserMessage(reason, "Không thể tải danh sách Dự án hỗ trợ."));
          }
        });
      } else {
        setProjects([]);
        setIsLoadingProjects(false);
      }
      return () => {
        isMounted = false;
      };
    }

    // Keep the selected Project in the option set while a correction flow
    // reloads projects for a newly edited Customer.  Normal Customer changes
    // clear activeProjectId first, so they still reset the list immediately.
    if (activeProjectIdRef.current === undefined) setProjects([]);
    setIsLoadingProjects(true);
    void catalogAdapter.loadProjects(activeCustomerId).then((loaded) => {
      if (isMounted) {
        setProjects((current) => {
          const selectedProjectId = activeProjectIdRef.current;
          if (!selectedProjectId || loaded.some((project) => project.id === selectedProjectId)) return loaded;
          const selectedProject = current.find((project) => project.id === selectedProjectId);
          return selectedProject ? [...loaded, selectedProject] : loaded;
        });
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
  }, [activeCustomerId, catalogAdapter, mode, needsProjects, reloadToken, requestKey, supportProjects.length]);

  // Keep a device resolved by SN when the lookup activates its Project; discard only
  // options that belong to a different Project.
  React.useEffect(() => {
    if (supportDevices.length === 0) {
      setDevices((current) => activeProjectId === undefined
        ? []
        : current.filter((device) => device.supportProjectId === undefined || device.supportProjectId === activeProjectId));
    }
  }, [activeProjectId, supportDevices.length]);

  const loadDeviceOptions = React.useCallback(async (keyword: string, nextLink?: string) => {
    const requestedProjectId = activeProjectId;
    if (!requestedProjectId || mode !== "create") return { options: [] as ITicketDeviceOption[] };

    try {
      let page: { options: readonly ITicketDeviceOption[]; nextLink?: string };
      if (supportDevices.length > 0) {
        const normalizedKeyword = normalizeDeviceSearchText(keyword);
        const matching = supportDevices.filter((device) => {
          if (device.supportProjectId !== undefined && device.supportProjectId !== requestedProjectId) return false;
          return !normalizedKeyword || normalizeDeviceSearchText(`${device.label} ${device.serial || device.serialNumber || ""}`).includes(normalizedKeyword);
        });
        const offset = Number(nextLink);
        const start = Number.isInteger(offset) && offset > 0 ? offset : 0;
        const options = matching.slice(start, start + 50);
        const nextOffset = start + options.length;
        page = { options, nextLink: nextOffset < matching.length ? String(nextOffset) : undefined };
      } else if (catalogAdapter) {
        page = await catalogAdapter.loadDevicePage(requestedProjectId, keyword, nextLink);
      } else {
        page = { options: [] };
      }

      if (activeProjectIdRef.current !== requestedProjectId) return { options: [] as ITicketDeviceOption[] };
      setDevices((current) => {
        const byId = new Map<number, ITicketDeviceOption>();
        current.forEach((device) => byId.set(device.id, device));
        page.options.forEach((device) => byId.set(device.id, device));
        return Array.from(byId.values());
      });
      return page;
    } catch (reason) {
      if (activeProjectIdRef.current === requestedProjectId) {
        setError(toTicketUserMessage(reason, "Không thể tải danh sách thiết bị của dự án."));
      }
      throw reason;
    }
  }, [activeProjectId, catalogAdapter, mode, supportDevices]);

  const resolveSerial = React.useCallback(async (serialNumber: string): Promise<ITicketSerialResolution | undefined> => {
    if (!catalogAdapter || mode !== "create") return undefined;
    const resolved = await catalogAdapter.resolveSerial(serialNumber);
    if (resolved) {
      setSerialProjects(resolved.projects);
      setDevices((current) => {
        const byId = new Map<number, ITicketDeviceOption>();
        current.forEach((device) => byId.set(device.id, device));
        byId.set(resolved.device.id, resolved.device);
        return Array.from(byId.values());
      });
    } else setSerialProjects([]);
    return resolved;
  }, [catalogAdapter, mode]);

  const searchSerialOptions = React.useCallback(async (keyword: string): Promise<readonly ITicketDeviceOption[]> => {
    if (!catalogAdapter || mode !== "create") return [];
    // TicketSerialPicker already shows a scoped, retryable error inline for a failed
    // keystroke search. Do not also raise the page-level catalog error toast here:
    // a throttled contains query on a broad prefix is expected and recoverable by
    // typing more characters, not a reason to tell the user the whole form failed.
    return catalogAdapter.searchSerialOptions(keyword);
  }, [catalogAdapter, mode]);

  React.useEffect(() => {
    if (mode !== "create" || !activeProjectId || supportDevices.length > 0 || devices.length > 0) return;
    void loadDeviceOptions("").catch(() => undefined);
  }, [activeProjectId, devices.length, loadDeviceOptions, mode, supportDevices.length]);

  const saveEmailSuggestion = React.useCallback(async (input: {
    email: string;
    displayName?: string;
    customerCode?: string;
  }): Promise<{ email: string; displayName: string; customerCode?: string }> => {
    if (!catalogAdapter) {
      throw new Error("Không thể lưu gợi ý Email vì nguồn dữ liệu chưa hỗ trợ.");
    }
    const saved = await catalogAdapter.saveRequesterEmailSuggestion(input);
    setEmailSuggestions((prev) => {
      const withoutExisting = prev.filter((item) => item.email.toLowerCase() !== saved.email.toLowerCase());
      return [saved, ...withoutExisting];
    });
    return saved;
  }, [catalogAdapter]);

  return {
    customers,
    emailSuggestions,
    projects: availableProjects,
    devices,
    severities,
    priorities,
    ticketTypes,
    channels,
    supportTeams,
    teamMembers,
    isLoading,
    isLoadingProjects: needsProjects && isLoadingProjects,
    isLoadingDevices: false,
    isLoadingSeverities: needsSeverities && isLoadingSeverities,
    preferredSeverityId,
    severityConfigurationMessage,
    loadDeviceOptions,
    searchSerialOptions: catalogAdapter ? searchSerialOptions : undefined,
    resolveSerial: catalogAdapter ? resolveSerial : undefined,
    saveEmailSuggestion: catalogAdapter ? saveEmailSuggestion : undefined,
    error: (catalogLoad?.key === catalogRequestKey && catalogLoad?.adapter === catalogAdapter ? error : undefined)
      || (hasLoadTimeout ? "Tải dữ liệu phiếu quá thời gian chờ. Vui lòng thử lại." : undefined),
    retry: () => {
      setError(undefined);
      setReloadToken((value) => value + 1);
    },
  };
};
