import * as React from "react";

import type { IAuditHistoryState } from "@core/ui/AuditHistoryPanel";
import { toSupportDataAccessMessage } from "@features/supportCore";
import type { TicketSeverity } from "@features/supportCore";

import type { IBusinessCalendar } from "../models/IBusinessCalendar";
import type { ICalendarException } from "../models/ICalendarException";
import type { ISlaAdministrationDataSource } from "../models/ISlaAdministrationDataSource";
import type { ISlaRuntimeAccess } from "../models/ISlaRuntimeAccess";
import type { IDataScopeResourceSnapshot } from "@features/supportAccess/domain/models";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";
import type { ISlaProjectMappingSynchronizationResult } from "../models/ISlaProjectMappingSynchronization";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPublishCommand,
  ISlaWarningPolicyDefinition,
  SlaWarningRecipientTarget,
} from "../models/ISlaPolicyAdministration";
import type { ITicketSlaAggregate } from "../models/ITicketSlaLifecycle";
import type { ISlaCommandActor } from "../models/ISlaControlWorkflow";
import type { SlaTicketWorkflowStatus } from "../models/ISlaControlWorkflow";
import type {
  ISlaNotificationEvaluationIssue,
  ISlaNotificationOutboxRecord,
  ISlaNotificationPreview,
  ISlaNotificationPreviewItem,
  ISlaRecipientContext,
  ISlaRecipientIdentity,
} from "../models/ISlaNotification";
import SlaControlWorkflowService from "../services/SlaControlWorkflowService";
import SlaDatabaseImportService from "../services/SlaDatabaseImportService";
import type {
  ISlaDatabaseExportArtifact,
  ISlaDatabaseImportOptions,
  ISlaDatabaseImportResult,
  ISlaDefinitionImportPreviewRow,
  ISlaWarningImportOptions,
  ISlaWarningImportPreviewRow,
  ISlaWarningImportResult,
} from "../services/SlaDatabaseImportService";
import type { ISlaExcelInspection, SlaExcelImportMode } from "../services/SlaExcelImportSchema";
import SlaNotificationAutomationService from "../services/SlaNotificationAutomationService";
import SlaPolicyAdministrationService from "../services/SlaPolicyAdministrationService";
import ProjectSlaMappingSynchronizationService from "../services/ProjectSlaMappingSynchronizationService";
import { createSlaProjectionCalendar } from "../services/SlaProjectionCalendarFactory";
import SlaResolverService from "../services/SlaResolverService";
import TicketSlaLifecycleService from "../services/TicketSlaLifecycleService";
import resolveSlaActorAccess from "../policies/SlaActorAccessPolicy";
import {
  getProjectSlaEffectivePeriodIssue,
  isProjectSlaProjectExpired,
} from "../policies/ProjectSlaMappingEffectivePeriodPolicy";
import { SLA_PERMISSION_ACTION_CODES } from "../constants";

const EMPTY_TICKET_SLA: ITicketSlaAggregate = {
  snapshot: {
    ticketId: 0,
    ticketCode: "",
    projectId: 0,
    severity: "Medium",
    state: "NotStarted",
    actuals: {},
    pauseHistory: [],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  },
  events: [],
};

const resolvePreviewRecipientIdentities = (
  emails: readonly string[],
  targets: readonly SlaWarningRecipientTarget[],
  identities?: ISlaRecipientContext["identities"],
): readonly ISlaRecipientIdentity[] => {
  const identityByEmail = new Map<string, ISlaRecipientIdentity>();
  targets.forEach((target) => {
    (identities?.[target] || []).forEach((identity) => {
      const normalizedEmail = identity.email.trim().toLowerCase();
      if (normalizedEmail && !identityByEmail.has(normalizedEmail)) {
        identityByEmail.set(normalizedEmail, { ...identity, email: normalizedEmail });
      }
    });
  });
  return emails.map((email) => {
    const normalizedEmail = email.trim().toLowerCase();
    return identityByEmail.get(normalizedEmail) || { email: normalizedEmail };
  });
};

const notificationRecipientEmail = (email: string): string => email.trim().toLowerCase();

const notificationRecipientIdentityMap = (
  identities: readonly ISlaRecipientIdentity[],
): Readonly<Record<string, ISlaRecipientIdentity>> => identities.reduce<Record<string, ISlaRecipientIdentity>>(
  (result, identity) => {
    const email = notificationRecipientEmail(identity.email);
    if (email) result[email] = { ...identity, email };
    return result;
  },
  {},
);

const resolveNotificationRecipientIdentityMap = async (
  dataSource: ISlaAdministrationDataSource,
  logs: readonly ISlaNotificationOutboxRecord[],
): Promise<Readonly<Record<string, ISlaRecipientIdentity>>> => {
  if (!dataSource.resolveNotificationRecipientIdentities) return {};
  const emails = Array.from(new Set(logs
    .reduce<string[]>((result, log) => result.concat(log.recipients), [])
    .map(notificationRecipientEmail)
    .filter(Boolean)));
  if (!emails.length) return {};
  try {
    return notificationRecipientIdentityMap(
      await dataSource.resolveNotificationRecipientIdentities(emails),
    );
  } catch (caught) {
    console.warn("[SLA_NOTIFICATION_RECIPIENT_IDENTITY_LOAD_FAILED]", caught);
    return {};
  }
};

export interface ISlaQueueEvaluationSummary {
  totalTickets: number;
  evaluatedTickets: number;
  skippedTickets: number;
  failedTickets: number;
  createdNotifications: number;
  existingNotifications: number;
  sentNotifications: number;
  failedNotifications: number;
  issueCount: number;
}

export const useSlaAdministrationVM = (
  access: ISlaRuntimeAccess | undefined,
  dataSource: ISlaAdministrationDataSource,
) => {
  const serviceRef = React.useRef<SlaPolicyAdministrationService>();
  const resolverRef = React.useRef<SlaResolverService>();
  const lifecycleRef = React.useRef<TicketSlaLifecycleService>();
  const controlRef = React.useRef<SlaControlWorkflowService>();
  const notificationRef = React.useRef<SlaNotificationAutomationService>();
  const databaseImportRef = React.useRef<SlaDatabaseImportService>();
  const mappingSynchronizationRef =
    React.useRef<ProjectSlaMappingSynchronizationService>();
  if (!serviceRef.current) serviceRef.current = new SlaPolicyAdministrationService();
  if (!resolverRef.current) resolverRef.current = new SlaResolverService();
  if (!lifecycleRef.current) lifecycleRef.current = new TicketSlaLifecycleService();
  if (!controlRef.current) controlRef.current = new SlaControlWorkflowService();
  if (!notificationRef.current) {
    notificationRef.current = new SlaNotificationAutomationService();
  }
  if (!databaseImportRef.current) {
    databaseImportRef.current = new SlaDatabaseImportService(dataSource);
  }
  if (!mappingSynchronizationRef.current) {
    mappingSynchronizationRef.current =
      new ProjectSlaMappingSynchronizationService();
  }

  const actorAccess = React.useMemo(() => resolveSlaActorAccess(access), [access]);
  const commandActor: ISlaCommandActor = actorAccess.actor;
  const mappingReadActionCode = actorAccess.canManageMapping
    ? SLA_PERMISSION_ACTION_CODES.mappingManage
    : SLA_PERMISSION_ACTION_CODES.view;

  const [policies, setPolicies] =
    React.useState<readonly ISlaPolicyAdministrationRecord[]>([]);
  const [warnings, setWarnings] =
    React.useState<readonly ISlaWarningPolicyDefinition[]>([]);
  const [calendars, setCalendars] =
    React.useState<readonly IBusinessCalendar[]>([]);
  const [calendarExceptions, setCalendarExceptions] =
    React.useState<readonly ICalendarException[]>([]);
  const [mappings, setMappings] =
    React.useState<readonly ISlaProjectSlaMapping[]>([]);
  const [projects, setProjects] =
    React.useState<readonly ISlaProjectOption[]>([]);
  const [severityOptions, setSeverityOptions] =
    React.useState<readonly string[]>([]);
  const [ticketSla, setTicketSla] =
    React.useState<ITicketSlaAggregate>(EMPTY_TICKET_SLA);
  const [ticketSlas, setTicketSlas] =
    React.useState<readonly ITicketSlaAggregate[]>([]);
  const [notificationLogs, setNotificationLogs] =
    React.useState<readonly ISlaNotificationOutboxRecord[]>([]);
  const [notificationRecipientIdentities, setNotificationRecipientIdentities] =
    React.useState<Readonly<Record<string, ISlaRecipientIdentity>>>({});
  const [notificationIssues, setNotificationIssues] =
    React.useState<readonly ISlaNotificationEvaluationIssue[]>([]);
  const [notificationEvaluationSummary, setNotificationEvaluationSummary] =
    React.useState<ISlaQueueEvaluationSummary>();
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSynchronizingMappings, setIsSynchronizingMappings] =
    React.useState(false);
  const [lastMappingSynchronization, setLastMappingSynchronization] =
    React.useState<ISlaProjectMappingSynchronizationResult>();
  const [error, setError] = React.useState<string>();
  const [policyHistory, setPolicyHistory] =
    React.useState<IAuditHistoryState>(() => ({
      isOpen: false,
      isLoading: false,
      versions: [],
      errorMessage: null,
      entityTitle: "",
    }));
  const policyHistoryRequestRef = React.useRef(0);
  const policyHistorySelectionRef =
    React.useRef<ISlaPolicyAdministrationRecord>();

  const isResourceAllowed = React.useCallback((
    actionCode: string,
    resource: IDataScopeResourceSnapshot,
  ): boolean => access?.isResourceAllowed
    ? access.isResourceAllowed(actionCode, resource)
    : true,
  [access]);

  const filterVisibleProjects = React.useCallback((
    projectOptions: readonly ISlaProjectOption[],
    visibleMappings: readonly ISlaProjectSlaMapping[],
  ): readonly ISlaProjectOption[] => {
    const mappedProjectIds = new Set(visibleMappings.map((mapping) => mapping.projectId));
    return projectOptions.filter((project) =>
      isResourceAllowed(
        mappingReadActionCode,
        { id: project.id, projectKey: project.code },
      ) || mappedProjectIds.has(project.id));
  }, [isResourceAllowed, mappingReadActionCode]);

  const refreshNotificationLogs = React.useCallback(async (
    logs: readonly ISlaNotificationOutboxRecord[],
    signal?: { isDisposed?: () => boolean },
  ): Promise<void> => {
    const visibleLogs = logs.filter((log) => isResourceAllowed(
      SLA_PERMISSION_ACTION_CODES.notificationManage,
      { id: log.ticketId, projectKey: String(log.projectId) },
    ));
    const identities = await resolveNotificationRecipientIdentityMap(dataSource, visibleLogs);
    if (signal?.isDisposed?.()) return;
    setNotificationLogs(visibleLogs);
    setNotificationRecipientIdentities(identities);
  }, [dataSource, isResourceAllowed]);

  const loadSlaData = React.useCallback(async (signal?: { isDisposed?: () => boolean }): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    if (!access || !access.can(SLA_PERMISSION_ACTION_CODES.view)) {
      setIsLoading(false);
      return;
    }
    try {
      const [snapshot, projectOptions, severities] = await Promise.all([
        dataSource.load(),
        dataSource.getProjectOptions
          ? dataSource.getProjectOptions()
          : Promise.resolve([]),
        dataSource.loadSeverities
          ? dataSource.loadSeverities()
          : Promise.resolve([]),
      ]);
      if (signal?.isDisposed?.()) return;
      setPolicies(snapshot.policies);
      setWarnings(snapshot.warnings);
      setCalendars(snapshot.calendars);
      setCalendarExceptions(snapshot.calendarExceptions);
      const visibleMappings = snapshot.mappings.filter((mapping) => isResourceAllowed(
        mappingReadActionCode,
        { id: mapping.id, projectKey: mapping.projectCode || String(mapping.projectId) },
      ));
      const visibleTicketSlas = (snapshot.ticketSlas || [snapshot.ticketSla]).filter((aggregate) =>
        isResourceAllowed(
          SLA_PERMISSION_ACTION_CODES.ticketView,
          {
            id: aggregate.snapshot.ticketId,
            projectKey: aggregate.snapshot.projectCode || String(aggregate.snapshot.projectId),
          },
        ));
      const selectedTicketSla = visibleTicketSlas.find((aggregate) =>
        aggregate.snapshot.ticketId === snapshot.ticketSla.snapshot.ticketId,
      ) || visibleTicketSlas[0] || EMPTY_TICKET_SLA;
      setMappings(visibleMappings);
      const loadedProjects = projectOptions as readonly ISlaProjectOption[];
      setProjects(filterVisibleProjects(loadedProjects, visibleMappings));
      const configuredSeverities = severities as readonly string[];
      const loadedSeverities = configuredSeverities
        .map((value) => value.trim())
        .filter((value, index, values) => !!value && values.indexOf(value) === index);
      setSeverityOptions(loadedSeverities);
      setTicketSla(selectedTicketSla);
      setTicketSlas(visibleTicketSlas);
      await refreshNotificationLogs(snapshot.notificationLogs, signal);
    } catch (caught: unknown) {
      if (signal?.isDisposed?.()) return;
      setError(thisError(caught, "Không thể tải dữ liệu SLA."));
    } finally {
      if (!signal?.isDisposed?.()) {
        setIsLoading(false);
      }
    }
  }, [
    access,
    dataSource,
    filterVisibleProjects,
    isResourceAllowed,
    mappingReadActionCode,
    refreshNotificationLogs,
  ]);

  React.useEffect(() => {
    let disposed = false;
    void loadSlaData({ isDisposed: () => disposed });
    return () => {
      disposed = true;
    };
  }, [loadSlaData]);

  const reload = React.useCallback(async (): Promise<void> => {
    await loadSlaData();
  }, [loadSlaData]);

  const canManageCatalog = actorAccess.canManageCatalog;
  const canPublishCatalog = actorAccess.canPublishCatalog;
  const canManageCalendar = actorAccess.canManageCalendar;
  const canManageMapping = actorAccess.canManageMapping;
  const canOperateSla = actorAccess.canOperateSla;
  const canApprovePause = actorAccess.canApprovePause;
  const canRejectPause = actorAccess.canRejectPause;
  const canResumeSla = actorAccess.canResumeSla;
  const canRecalculateSla = actorAccess.canRecalculateSla;
  const canManageNotifications = actorAccess.canManageNotifications;
  const requireCatalogAdmin = React.useCallback(() => {
    if (!canManageCatalog) {
      throw new Error("Bạn không có quyền quản lý danh mục SLA.");
    }
  }, [canManageCatalog]);
  const requireCatalogPublisher = React.useCallback(() => {
    if (!canPublishCatalog) {
      throw new Error("SLA definition publish permission is required.");
    }
  }, [canPublishCatalog]);
  const requireMappingManager = React.useCallback((mapping?: ISlaProjectSlaMapping) => {
    if (!canManageMapping) {
      throw new Error("Bạn không có quyền quản lý SLA mapping trong phạm vi được giao.");
    }
    if (mapping && access?.isResourceAllowed && !access.isResourceAllowed(
      SLA_PERMISSION_ACTION_CODES.mappingManage,
      { id: mapping.id, projectKey: mapping.projectCode || String(mapping.projectId) },
    )) {
      throw new Error("SLA mapping is outside the assigned data scope.");
    }
  }, [access, canManageMapping]);

  const mappingLinkProjections = React.useMemo(() =>
    mappingSynchronizationRef.current!.projectAll(
      mappings,
      projects,
      policies,
      calendars,
      new Date(),
    ),
  [calendars, mappings, policies, projects]);

  const publish = React.useCallback(async (
    command: ISlaPublishCommand,
  ): Promise<boolean> => {
    try {
      requireCatalogPublisher();
      const saved = await dataSource.publishPolicyCommand(command);
      setPolicies((current) => current.some((item) => item.id === saved.id)
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [...current, saved]);
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể publish SLA."));
      return false;
    }
  }, [dataSource, requireCatalogPublisher]);

  const refreshDefinitions = React.useCallback(async (): Promise<boolean> => {
    try {
      const refreshed = await dataSource.loadPolicies();
      setPolicies(refreshed);
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể tải lại SLA Definitions."));
      return false;
    }
  }, [dataSource]);

  const importDefinitions = React.useCallback(async (
    file: File,
    options: ISlaDatabaseImportOptions,
  ): Promise<ISlaDatabaseImportResult> => {
    requireCatalogPublisher();
    const result = await databaseImportRef.current!.importFile(file, {
      ...options,
      projects: options.projects || projects,
      existingMappings: options.existingMappings || mappings,
    });
    await refreshDefinitions();
    return result;
  }, [mappings, projects, refreshDefinitions, requireCatalogPublisher]);

  const inspectImportFile = React.useCallback((
    file: File,
    mode: SlaExcelImportMode,
  ): Promise<ISlaExcelInspection> => SlaDatabaseImportService.inspectFile(file, mode), []);

  const createImportTemplate = React.useCallback((
    mode: SlaExcelImportMode,
  ): Promise<ISlaDatabaseExportArtifact> => SlaDatabaseImportService.createImportTemplate(mode), []);

  const previewDefinitionImport = React.useCallback((
    file: File,
    options: ISlaDatabaseImportOptions,
  ): Promise<readonly ISlaDefinitionImportPreviewRow[]> => {
    requireCatalogPublisher();
    return databaseImportRef.current!.previewDefinitions(file, {
      ...options,
      projects: options.projects || projects,
      existingMappings: options.existingMappings || mappings,
    });
  }, [mappings, projects, requireCatalogPublisher]);

  const exportDefinitions = React.useCallback((): Promise<ISlaDatabaseExportArtifact> =>
    SlaDatabaseImportService.exportPolicies(policies), [policies]);

  const previewWarningImport = React.useCallback((
    file: File,
    options: Pick<ISlaWarningImportOptions, "columnMapping"> = {},
  ): Promise<readonly ISlaWarningImportPreviewRow[]> => {
    if (!canManageNotifications) throw new Error("SLA escalation permission is required.");
    return databaseImportRef.current!.previewWarnings(file, {
      policies,
      existingWarnings: warnings,
      ...options,
    });
  }, [canManageNotifications, policies, warnings]);

  const importWarnings = React.useCallback(async (
    file: File,
    options: Pick<ISlaWarningImportOptions, "columnMapping" | "selectedWarningKeys"> = {},
  ): Promise<ISlaWarningImportResult> => {
    if (!canManageNotifications) throw new Error("SLA escalation permission is required.");
    const result = await databaseImportRef.current!.importWarnings(file, {
      policies,
      existingWarnings: warnings,
      notificationChannels: ["Email"],
      skipExisting: true,
      ...options,
    });
    setWarnings((current) => [...current, ...result.imported]);
    return result;
  }, [canManageNotifications, policies, warnings]);

  const openPolicyHistory = React.useCallback(async (
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<void> => {
    const requestId = ++policyHistoryRequestRef.current;
    policyHistorySelectionRef.current = policy;
    setPolicyHistory({
      isOpen: true,
      isLoading: true,
      versions: [],
      errorMessage: null,
      entityTitle: `${policy.code} · phiên bản ${policy.revisionLabel}`,
    });
    try {
      const versions = await dataSource.loadPolicyHistory(policy.id);
      if (requestId !== policyHistoryRequestRef.current) return;
      setPolicyHistory((current) => ({
        ...current,
        isLoading: false,
        versions: [...versions],
      }));
    } catch (caught) {
      if (requestId !== policyHistoryRequestRef.current) return;
      setPolicyHistory((current) => ({
        ...current,
        isLoading: false,
        errorMessage: thisError(
          caught,
          "Không thể tải lịch sử phiên bản SLA.",
        ),
      }));
    }
  }, [dataSource]);

  const retryPolicyHistory = React.useCallback(async (): Promise<void> => {
    const policy = policyHistorySelectionRef.current;
    if (policy) await openPolicyHistory(policy);
  }, [openPolicyHistory]);

  const closePolicyHistory = React.useCallback((): void => {
    policyHistoryRequestRef.current += 1;
    policyHistorySelectionRef.current = undefined;
    setPolicyHistory((current) => ({
      ...current,
      isOpen: false,
      isLoading: false,
    }));
  }, []);

  const archive = React.useCallback(async (id: number): Promise<boolean> => {
    try {
      requireCatalogAdmin();
      await dataSource.archivePolicy(id);
      setPolicies((current) => current.map((item) =>
        item.id === id ? { ...item, status: "Archived" } : item));
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể archive SLA."));
      return false;
    }
  }, [dataSource, requireCatalogAdmin]);

  const saveWarning = React.useCallback(async (
    warning: ISlaWarningPolicyDefinition,
  ): Promise<boolean> => {
    try {
      if (!canManageNotifications) {
        throw new Error("SLA escalation permission is required.");
      }
      serviceRef.current!.validateWarning(warning);
      const saved = await dataSource.saveWarning(warning);
      setWarnings((current) => [
        ...current.filter((item) => item.id !== saved.id),
        saved,
      ]);
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể lưu warning policy."));
      return false;
    }
  }, [canManageNotifications, dataSource]);

  const saveCalendar = React.useCallback(async (
    calendar: IBusinessCalendar,
  ): Promise<boolean> => {
    try {
      if (!canManageCalendar) {
        throw new Error("SLA calendar permission is required.");
      }
      resolverRef.current!.validateCalendar(calendar);
      const saved = await dataSource.saveCalendar(calendar);
      setCalendars((current) => [
        ...current.filter((item) => item.id !== saved.id),
        saved,
      ]);
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể lưu calendar."));
      return false;
    }
  }, [canManageCalendar, dataSource]);

  const saveCalendarException = React.useCallback(async (
    exception: ICalendarException,
  ): Promise<boolean> => {
    try {
      if (!canManageCalendar) {
        throw new Error("SLA calendar permission is required.");
      }
      const saved = await dataSource.saveCalendarException(exception);
      setCalendarExceptions((current) => [
        ...current.filter((item) => item.id !== saved.id),
        saved,
      ].sort((left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name)));
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể lưu ngày nghỉ/ngày làm bù."));
      return false;
    }
  }, [canManageCalendar, dataSource]);

  const saveMapping = React.useCallback(async (
    mapping: ISlaProjectSlaMapping,
  ): Promise<boolean> => {
    try {
      const scopedMapping = mapping.projectCode
        ? mapping
        : {
          ...mapping,
          projectCode: projects.find((project) => project.id === mapping.projectId)?.code,
      };
      requireMappingManager(scopedMapping);
      const project = projects.find((item) => item.id === mapping.projectId);
      const periodIssue = getProjectSlaEffectivePeriodIssue(mapping, project);
      if (periodIssue && !isProjectSlaProjectExpired(project)) {
        throw new Error(periodIssue);
      }
      resolverRef.current!.validateMappingPriorities(
        policies,
        [...mappings.filter((item) => item.id !== mapping.id), mapping],
      );
      const saved = await dataSource.saveMapping(mapping);
      setMappings((current) => [
        ...current.filter((item) => item.id !== saved.id),
        saved,
      ]);
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể lưu SLA mapping."));
      return false;
    }
  }, [dataSource, mappings, policies, projects, requireMappingManager]);

  const synchronizeMappings = React.useCallback(async ():
  Promise<ISlaProjectMappingSynchronizationResult | undefined> => {
    try {
      requireMappingManager();
      mappings.forEach((mapping) => requireMappingManager(mapping));
      if (!dataSource.synchronizeProjectMappings) {
        throw new Error("Đồng bộ liên kết dự án chưa được cấu hình.");
      }
      setIsSynchronizingMappings(true);
      const result = await dataSource.synchronizeProjectMappings(
        mappings.map((mapping) => mapping.id),
      );
      const synchronizedById = new Map(
        result.mappings.map((mapping) => [mapping.id, mapping]),
      );
      setMappings((current) => current.map((mapping) =>
        synchronizedById.get(mapping.id) || mapping));
      setProjects(filterVisibleProjects(result.projects, result.mappings));
      setLastMappingSynchronization(result);
      setError(undefined);
      return result;
    } catch (caught) {
      setError(thisError(caught, "Không thể đồng bộ liên kết dự án."));
      return undefined;
    } finally {
      setIsSynchronizingMappings(false);
    }
  }, [
    dataSource,
    filterVisibleProjects,
    mappings,
    requireMappingManager,
  ]);

  const preview = React.useCallback((
    projectId: number,
    severity: TicketSeverity,
  ) => resolverRef.current!.resolve(
    projectId,
    severity,
    new Date(),
    policies,
    mappings,
  ), [mappings, policies]);

  const selectedPolicy = React.useMemo(
    () => policies.find((policy) => policy.id === ticketSla.snapshot.projection?.policy.id),
    [policies, ticketSla.snapshot.projection?.policy.id],
  );
  const projectionCalendar = React.useMemo(() => {
    if (!selectedPolicy || selectedPolicy.calendarType === "AlwaysOn") {
      return selectedPolicy ? { kind: "AlwaysOn" as const } : undefined;
    }
    return createSlaProjectionCalendar(
      calendars.find((calendar) => calendar.id === selectedPolicy.businessCalendarId),
    );
  }, [calendars, selectedPolicy]);
  const getProjectionCalendar = React.useCallback((aggregate: ITicketSlaAggregate) => {
    const policyId = aggregate.snapshot.projection?.policy.id || aggregate.snapshot.policyId;
    const policy = policies.find((candidate) => candidate.id === policyId);
    if (!policy || policy.calendarType === "AlwaysOn") return policy ? { kind: "AlwaysOn" as const } : undefined;
    return createSlaProjectionCalendar(
      calendars.find((calendar) => calendar.id === policy.businessCalendarId),
    );
  }, [calendars, policies]);

  const persistTicket = React.useCallback(async (
    candidate: ITicketSlaAggregate,
    actionCode: string,
  ): Promise<boolean> => {
    try {
      const resource: IDataScopeResourceSnapshot = {
        id: candidate.snapshot.ticketId,
        projectKey: candidate.snapshot.projectCode || String(candidate.snapshot.projectId),
      };
      const allowed = access?.isResourceAllowed
        ? access.isResourceAllowed(actionCode, resource)
        : access?.can(actionCode) === true;
      if (!allowed) {
        throw new Error("Bạn không có quyền ADM để thao tác SLA.");
      }
      const saved = await dataSource.saveTicketSla(candidate);
      setTicketSla(saved);
      setTicketSlas((current) => current.map((item) =>
        item.snapshot.ticketId === saved.snapshot.ticketId ? saved : item));
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể lưu Ticket SLA."));
      return false;
    }
  }, [access, dataSource]);

  const monitorTicket = React.useCallback(async (): Promise<boolean> =>
    persistTicket(lifecycleRef.current!.evaluate(
      ticketSla,
      new Date(),
      "SLA Monitor",
      projectionCalendar,
    ), SLA_PERMISSION_ACTION_CODES.ticketOperate), [persistTicket, projectionCalendar, ticketSla]);

  const recordFirstResponse = React.useCallback(async (): Promise<boolean> =>
    persistTicket(lifecycleRef.current!.recordFirstResponse(
      ticketSla,
      new Date(),
      "Support Agent",
      projectionCalendar,
    ), SLA_PERMISSION_ACTION_CODES.ticketOperate), [persistTicket, projectionCalendar, ticketSla]);

  const resolveTicket = React.useCallback(async (): Promise<boolean> =>
    persistTicket(lifecycleRef.current!.recordResolved(
      ticketSla,
      new Date(),
      "Support Agent",
      projectionCalendar,
    ), SLA_PERMISSION_ACTION_CODES.ticketOperate), [persistTicket, projectionCalendar, ticketSla]);

  const runControl = React.useCallback(async (
    command: (current: ITicketSlaAggregate) => ITicketSlaAggregate,
    actionCode: string,
  ): Promise<boolean> => {
    try {
      return await persistTicket(command(ticketSla), actionCode);
    } catch (caught) {
      setError(thisError(caught, "Không thể cập nhật SLA."));
      return false;
    }
  }, [persistTicket, ticketSla]);

  const requestPause = React.useCallback((
    reason: string,
    ticketStatus: Extract<SlaTicketWorkflowStatus, "WaitingCustomer" | "ApprovedHold"> =
      "WaitingCustomer",
  ) =>
    runControl((current) => controlRef.current!.requestPause(current, {
      ticketStatus,
      reason,
      actor: commandActor,
      occurredAt: new Date(),
    }), SLA_PERMISSION_ACTION_CODES.ticketOperate), [commandActor, runControl]);

  const approvePause = React.useCallback((note?: string) =>
    canApprovePause ? runControl((current) => controlRef.current!.approvePause(current, {
      actor: commandActor,
      occurredAt: new Date(),
      note: note || "Approved from SLA control panel",
    }), SLA_PERMISSION_ACTION_CODES.pauseApprove) : Promise.resolve(false), [canApprovePause, commandActor, runControl]);

  const rejectPause = React.useCallback((note: string) => canRejectPause
    ? runControl((current) => controlRef.current!.rejectPause(current, {
      actor: commandActor,
      occurredAt: new Date(),
      note,
    }), SLA_PERMISSION_ACTION_CODES.pauseReject) : Promise.resolve(false), [canRejectPause, commandActor, runControl]);

  const resumeSla = React.useCallback(() => canResumeSla
    ? runControl((current) => controlRef.current!.resume(current, {
      ticketStatus: "InProgress",
      actor: commandActor,
      occurredAt: new Date(),
      calendar: projectionCalendar,
    }), SLA_PERMISSION_ACTION_CODES.resume) : Promise.resolve(false), [canResumeSla, commandActor, projectionCalendar, runControl]);

  const recalculateSla = React.useCallback(async (
    reason: string,
  ): Promise<boolean> => {
    try {
      if (!canRecalculateSla) throw new Error("Bạn không có quyền tính lại SLA.");
      const catalog = await dataSource.getRecalculationCatalog();
      return await runControl((current) => controlRef.current!.recalculate(
        current,
        {
          ticketStatus: "InProgress",
          reason,
          actor: commandActor,
          occurredAt: new Date(),
          policies: catalog.policies,
          mappings: catalog.mappings,
          projectionCalendar,
          businessCalendar: selectedPolicy?.businessCalendarId
            ? calendars.find((calendar) => calendar.id === selectedPolicy.businessCalendarId)
            : undefined,
        },
      ), SLA_PERMISSION_ACTION_CODES.recalculate);
    } catch (caught) {
      setError(thisError(caught, "Không thể recalculation SLA."));
      return false;
    }
  }, [calendars, canRecalculateSla, commandActor, dataSource, projectionCalendar, runControl, selectedPolicy, ticketSla.snapshot.projection?.policy.id]);

  const evaluateNotifications = React.useCallback(async (
    selectedKeys?: ReadonlySet<string> | readonly string[],
  ): Promise<ISlaQueueEvaluationSummary | undefined> => {
    const selectedKeySet = selectedKeys ? new Set(selectedKeys) : undefined;
    try {
      if (!canManageNotifications) {
        throw new Error("Bạn không có quyền ADM để đánh giá hàng đợi thông báo SLA.");
      }
      const asOf = new Date();
      const currentLogs = (await dataSource.getNotificationLogs()).filter((log) => isResourceAllowed(
        SLA_PERMISSION_ACTION_CODES.notificationManage,
        { id: log.ticketId, projectKey: String(log.projectId) },
      ));
      const knownKeys = new Set(currentLogs.map((item) => item.idempotencyKey));
      const currentLogsByKey = new Map(currentLogs.map((item) => [item.idempotencyKey, item]));
      const authorizedNotificationIds = new Set<number>();
      const issues: ISlaNotificationEvaluationIssue[] = [];
      const summary: ISlaQueueEvaluationSummary = {
        totalTickets: ticketSlas.length,
        evaluatedTickets: 0,
        skippedTickets: 0,
        failedTickets: 0,
        createdNotifications: 0,
        existingNotifications: 0,
        sentNotifications: 0,
        failedNotifications: 0,
        issueCount: 0,
      };

      for (const aggregate of ticketSlas) {
        if (["Resolved", "Closed", "Cancelled"].includes(aggregate.snapshot.ticketStatus || "")) {
          if (aggregate.snapshot.nextSlaActionAt) {
            await dataSource.saveTicketSla({
              ...aggregate,
              snapshot: { ...aggregate.snapshot, nextSlaActionAt: undefined },
            });
          }
          summary.skippedTickets += 1;
          continue;
        }
        const projection = aggregate.snapshot.projection;
        if (!projection) {
          summary.skippedTickets += 1;
          continue;
        }
        let evaluatedAggregate = aggregate;
        try {
          // Warning evaluation also acts as the SLA maintenance tick. This
          // persists Breached/SLA_BREACHED for open tickets before creating
          // notification candidates, so the two read models stay aligned.
          const calendar = getProjectionCalendar(aggregate);
          if (projection.calendarType === "BusinessHours" && !calendar) {
            throw new Error("Lịch chính sách chưa có khung giờ hợp lệ.");
          }
          const evaluated = lifecycleRef.current!.evaluate(
            aggregate,
            asOf,
            "SLA Monitor",
            calendar,
          );
          if (
            evaluated.snapshot.state !== aggregate.snapshot.state ||
            evaluated.events.length !== aggregate.events.length
          ) {
            evaluatedAggregate = await dataSource.saveTicketSla(evaluated);
            setTicketSlas((current) => current.map((item) =>
              item.snapshot.ticketId === evaluatedAggregate.snapshot.ticketId
                ? evaluatedAggregate
                : item));
          } else {
            evaluatedAggregate = evaluated;
          }
        } catch (caught) {
          summary.failedTickets += 1;
          console.error("[SLA_TICKET_STATUS_EVALUATION_FAILED]", {
            ticketId: aggregate.snapshot.ticketId,
            error: caught,
          });
          continue;
        }

        const evaluatedProjection = evaluatedAggregate.snapshot.projection;
        const evaluatedRules = evaluatedProjection
          ? warnings.filter((warning) => warning.isActive && warning.slaDefinitionId === evaluatedProjection.policy.id)
          : [];
        if (evaluatedAggregate.snapshot.actuals.resolvedAt || evaluatedProjection?.pauseReason || !evaluatedRules.length) {
          if (evaluatedAggregate.snapshot.nextSlaActionAt) {
            await dataSource.saveTicketSla({
              ...evaluatedAggregate,
              snapshot: { ...evaluatedAggregate.snapshot, nextSlaActionAt: undefined },
            });
          }
          summary.skippedTickets += 1;
          continue;
        }
        try {
          const calendar = getProjectionCalendar(evaluatedAggregate);
          if (projection.calendarType === "BusinessHours" && !calendar) {
            throw new Error("Lịch chính sách chưa có khung giờ hợp lệ.");
          }
          const readModel = lifecycleRef.current!.toReadModel(evaluatedAggregate, asOf, calendar);
          const recipientTargets = Array.from(new Set(evaluatedRules.reduce<ISlaWarningPolicyDefinition["recipientTargets"][number][]>((targets, warning) =>
            targets.concat(warning.recipientTargets), [])));
          const recipients = await dataSource.getNotificationRecipients(
            evaluatedAggregate.snapshot.ticketId,
            recipientTargets,
          );
          const evaluation = notificationRef.current!.evaluate({
            aggregate: evaluatedAggregate,
            readModel,
            rules: evaluatedRules,
            recipients,
            asOf,
          });
          summary.evaluatedTickets += 1;
          issues.push(...evaluation.issues);
          for (const candidate of evaluation.candidates) {
            const isSelected = !selectedKeySet || selectedKeySet.has(candidate.idempotencyKey);
            if (knownKeys.has(candidate.idempotencyKey)) {
              summary.existingNotifications += 1;
              const existingId = currentLogsByKey.get(candidate.idempotencyKey)?.id;
              if (existingId && isSelected) authorizedNotificationIds.add(existingId);
              continue;
            }
            const appended = await dataSource.appendNotificationIfAbsent(candidate);
            knownKeys.add(candidate.idempotencyKey);
            if (appended.record.id && isSelected) authorizedNotificationIds.add(appended.record.id);
            if (appended.created) summary.createdNotifications += 1;
            else summary.existingNotifications += 1;
          }
          const nextSlaActionAt = notificationRef.current!.getNextActionAt({
            aggregate: evaluatedAggregate,
            rules: evaluatedRules,
            asOf,
            calendar,
            completedKeys: Array.from(knownKeys),
          });
          const currentNext = evaluatedAggregate.snapshot.nextSlaActionAt?.getTime();
          if (currentNext !== nextSlaActionAt?.getTime()) {
            const scheduledAggregate = await dataSource.saveTicketSla({
              ...evaluatedAggregate,
              snapshot: { ...evaluatedAggregate.snapshot, nextSlaActionAt },
            });
            setTicketSlas((current) => current.map((item) =>
              item.snapshot.ticketId === scheduledAggregate.snapshot.ticketId
                ? scheduledAggregate
                : item));
          }
        } catch (caught) {
          summary.failedTickets += 1;
          console.error("[SLA_QUEUE_TICKET_EVALUATION_FAILED]", {
            ticketId: aggregate.snapshot.ticketId,
            ticketCode: aggregate.snapshot.ticketCode,
            error: caught,
          });
        }
      }
      if (dataSource.dispatchNotificationsByIds && authorizedNotificationIds.size) {
        const dispatchResult = await dataSource.dispatchNotificationsByIds(
          Array.from(authorizedNotificationIds).slice(0, 100),
          asOf,
        );
        summary.sentNotifications = dispatchResult.sent;
        summary.failedNotifications = dispatchResult.failed;
      }
      summary.issueCount = issues.length;
      await refreshNotificationLogs(await dataSource.getNotificationLogs());
      setNotificationIssues(issues);
      setNotificationEvaluationSummary(summary);
      setError(undefined);
      return summary;
    } catch (caught) {
      setError(thisError(caught, "Không thể đánh giá hàng đợi thông báo SLA."));
      return undefined;
    }
  }, [canManageNotifications, dataSource, getProjectionCalendar, isResourceAllowed, refreshNotificationLogs, ticketSlas, warnings]);

  /**
   * Reads the same SLA warning queue as the send command, but deliberately
   * skips every write: no SLA maintenance update, outbox append or dispatch.
   * The UI uses this snapshot as the human review gate before sending.
   */
  const previewNotifications = React.useCallback(async (): Promise<ISlaNotificationPreview | undefined> => {
    try {
      if (!canManageNotifications) {
        throw new Error("Bạn không có quyền ADM để xem trước cảnh báo SLA.");
      }
      const asOf = new Date();
      const currentLogs = (await dataSource.getNotificationLogs()).filter((log) => isResourceAllowed(
        SLA_PERMISSION_ACTION_CODES.notificationManage,
        { id: log.ticketId, projectKey: String(log.projectId) },
      ));
      const knownKeys = new Set(currentLogs.map((item) => item.idempotencyKey));
      const items: ISlaNotificationPreviewItem[] = [];
      const issues: ISlaNotificationEvaluationIssue[] = [];
      const summary = {
        totalTickets: ticketSlas.length,
        evaluatedTickets: 0,
        skippedTickets: 0,
        failedTickets: 0,
      };

      for (const aggregate of ticketSlas) {
        if (["Resolved", "Closed", "Cancelled"].includes(aggregate.snapshot.ticketStatus || "")) {
          summary.skippedTickets += 1;
          continue;
        }
        const projection = aggregate.snapshot.projection;
        if (!projection) {
          summary.skippedTickets += 1;
          continue;
        }

        let evaluatedAggregate = aggregate;
        try {
          const calendar = getProjectionCalendar(aggregate);
          if (projection.calendarType === "BusinessHours" && !calendar) {
            throw new Error("Lịch chính sách chưa có khung giờ hợp lệ.");
          }
          evaluatedAggregate = lifecycleRef.current!.evaluate(
            aggregate,
            asOf,
            "SLA Monitor",
            calendar,
          );
        } catch (caught) {
          summary.failedTickets += 1;
          console.error("[SLA_TICKET_STATUS_PREVIEW_FAILED]", {
            ticketId: aggregate.snapshot.ticketId,
            error: caught,
          });
          continue;
        }

        const evaluatedProjection = evaluatedAggregate.snapshot.projection;
        const evaluatedRules = evaluatedProjection
          ? warnings.filter((warning) => warning.isActive && warning.slaDefinitionId === evaluatedProjection.policy.id)
          : [];
        if (evaluatedAggregate.snapshot.actuals.resolvedAt || evaluatedProjection?.pauseReason || !evaluatedRules.length) {
          summary.skippedTickets += 1;
          continue;
        }

        try {
          const calendar = getProjectionCalendar(evaluatedAggregate);
          if (projection.calendarType === "BusinessHours" && !calendar) {
            throw new Error("Lịch chính sách chưa có khung giờ hợp lệ.");
          }
          const readModel = lifecycleRef.current!.toReadModel(evaluatedAggregate, asOf, calendar);
          // Assignee is read for the preview even when a rule only notifies a
          // TeamLead or Leadership. It is never added to a candidate unless
          // that rule explicitly targets Assignee.
          const recipientTargets = Array.from(new Set<ISlaWarningPolicyDefinition["recipientTargets"][number]>([
            "Assignee",
            ...evaluatedRules.reduce<ISlaWarningPolicyDefinition["recipientTargets"][number][]>((targets, warning) =>
              targets.concat(warning.recipientTargets), []),
          ]));
          const recipients = await dataSource.getNotificationRecipients(
            evaluatedAggregate.snapshot.ticketId,
            recipientTargets,
          );
          const evaluation = notificationRef.current!.evaluate({
            aggregate: evaluatedAggregate,
            readModel,
            rules: evaluatedRules,
            recipients,
            asOf,
          });
          summary.evaluatedTickets += 1;
          issues.push(...evaluation.issues);

          const fallbackAssignees: readonly ISlaRecipientIdentity[] =
            (recipients.targets.Assignee || []).map((email) => ({ email }));
          const assignees = recipients.identities?.Assignee?.length
            ? recipients.identities.Assignee
            : fallbackAssignees;
          const baseItem = {
            ticketSlaId: evaluatedAggregate.snapshot.id,
            ticketId: evaluatedAggregate.snapshot.ticketId,
            ticketCode: evaluatedAggregate.snapshot.ticketCode,
            projectId: evaluatedAggregate.snapshot.projectId,
            projectCode: evaluatedAggregate.snapshot.projectCode,
            projectName: evaluatedAggregate.snapshot.projectName,
            severity: evaluatedAggregate.snapshot.severity,
            state: evaluatedAggregate.snapshot.state,
            policyCode: readModel.policyCode,
            assignees,
          };

          evaluation.candidates.forEach((candidate) => {
            const rule = evaluatedRules.find((warning) => warning.id === candidate.warningRuleId);
            items.push({
              ...baseItem,
              idempotencyKey: candidate.idempotencyKey,
              warningRuleId: candidate.warningRuleId,
              milestone: rule?.milestone,
              target: candidate.target,
              action: candidate.action,
              channel: candidate.channel,
              recipientTargets: rule?.recipientTargets || [],
              recipients: candidate.recipients,
              recipientIdentities: resolvePreviewRecipientIdentities(
                candidate.recipients,
                rule?.recipientTargets || [],
                recipients.identities,
              ),
              status: knownKeys.has(candidate.idempotencyKey) ? "Existing" : "New",
            });
          });

          evaluation.issues.forEach((issue) => {
            const rule = evaluatedRules.find((warning) => warning.id === issue.warningRuleId);
            items.push({
              ...baseItem,
              idempotencyKey: `issue:${evaluatedAggregate.snapshot.ticketId}:${issue.warningRuleId}:${issue.code}`,
              warningRuleId: issue.warningRuleId,
              milestone: rule?.milestone,
              action: rule?.action,
              channel: rule?.notificationChannels[0],
              recipientTargets: rule?.recipientTargets || [],
              recipients: [],
              recipientIdentities: [],
              status: "Blocked",
              issueCode: issue.code,
              issue: issue.message,
            });
          });
        } catch (caught) {
          summary.failedTickets += 1;
          console.error("[SLA_QUEUE_PREVIEW_FAILED]", {
            ticketId: aggregate.snapshot.ticketId,
            ticketCode: aggregate.snapshot.ticketCode,
            error: caught,
          });
        }
      }

      setError(undefined);
      return {
        asOf,
        ...summary,
        items,
        issues,
      };
    } catch (caught) {
      setError(thisError(caught, "Không thể xem trước cảnh báo SLA."));
      return undefined;
    }
  }, [canManageNotifications, dataSource, getProjectionCalendar, isResourceAllowed, ticketSlas, warnings]);

  const updateNotification = React.useCallback(async (
    key: string,
    transition: (
      record: ISlaNotificationOutboxRecord,
    ) => ISlaNotificationOutboxRecord,
  ): Promise<boolean> => {
    try {
      if (!canManageNotifications) throw new Error("SLA_NOTIFICATION_PERMISSION_DENIED");
      const record = notificationLogs.find((item) =>
        item.idempotencyKey === key);
      if (!record) throw new Error("Không tìm thấy bản ghi thông báo cần cập nhật.");
      await dataSource.saveNotification(transition(record));
      await refreshNotificationLogs(await dataSource.getNotificationLogs());
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể cập nhật notification."));
      return false;
    }
  }, [canManageNotifications, dataSource, isResourceAllowed, notificationLogs, refreshNotificationLogs]);

  const replayNotification = React.useCallback((key: string) =>
    updateNotification(key, (record) =>
      notificationRef.current!.replay(
        record,
        "Manual replay from SLA admin",
        new Date(),
      )),
  [updateNotification]);

  const nextSlaActionAt = React.useMemo(() =>
    notificationRef.current!.getNextActionAt({
      aggregate: ticketSla,
      rules: warnings,
      asOf: ticketSla.snapshot.projection?.startedAt || new Date(),
      calendar: projectionCalendar,
    }), [projectionCalendar, ticketSla, warnings]);

  const ticketSlaReadModel = React.useMemo(() =>
    lifecycleRef.current!.toReadModel(ticketSla, new Date(), projectionCalendar),
  [projectionCalendar, ticketSla]);

  const ticketSlaItems = React.useMemo(() => ticketSlas.map((aggregate) => ({
    aggregate,
    readModel: lifecycleRef.current!.toReadModel(
      aggregate,
      new Date(),
      getProjectionCalendar(aggregate),
    ),
  })), [getProjectionCalendar, ticketSlas]);

  const selectTicketSla = React.useCallback((aggregate: ITicketSlaAggregate) => {
    setTicketSla(aggregate);
  }, []);

  return {
    policies,
    warnings,
    calendars,
    calendarExceptions,
    mappings,
    projects,
    severityOptions,
    ticketSla,
    ticketSlaItems,
    ticketSlaReadModel,
    selectTicketSla,
    notificationLogs,
    notificationRecipientIdentities,
    notificationIssues,
    notificationEvaluationSummary,
    nextSlaActionAt,
    commandActor,
    canManageCatalog,
    canPublishCatalog,
    canManageCalendar,
    canManageMapping,
    canOperateSla,
    canApprovePause,
    canRejectPause,
    canResumeSla,
    canRecalculateSla,
    canManageNotifications,
    isLoading,
    isSynchronizingMappings,
    error,
    lastMappingSynchronization,
    mappingLinkProjections,
    policyHistory,
    publish,
    refreshDefinitions,
    importDefinitions,
    inspectImportFile,
    createImportTemplate,
    previewDefinitionImport,
    exportDefinitions,
    importWarnings,
    previewWarningImport,
    openPolicyHistory,
    retryPolicyHistory,
    closePolicyHistory,
    archive,
    saveWarning,
    saveCalendar,
    saveCalendarException,
    saveMapping,
    synchronizeMappings,
    preview,
    monitorTicket,
    recordFirstResponse,
    resolveTicket,
    requestPause,
    approvePause,
    rejectPause,
    resumeSla,
    recalculateSla,
    evaluateNotifications,
    previewNotifications,
    replayNotification,
    reload,
  };
};

export type ISlaAdministrationViewModel = ReturnType<typeof useSlaAdministrationVM>;

const thisError = (caught: unknown, fallback: string, resourceName?: string): string =>
  toSupportDataAccessMessage(caught, fallback, resourceName);
