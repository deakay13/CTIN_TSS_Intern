import * as React from "react";

import type { IAuditHistoryState } from "@core/ui/AuditHistoryPanel";
import type { TicketSeverity } from "@features/supportCore";

import type { IBusinessCalendar } from "../models/IBusinessCalendar";
import type { ISlaAdministrationDataSource } from "../models/ISlaAdministrationDataSource";
import type { ISlaRuntimeAccess } from "../models/ISlaRuntimeAccess";
import { SLA_PERMISSION_ACTION_CODES } from "../constants";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPublishCommand,
  ISlaRecipientPermissionSetReference,
  ISlaWarningPolicyDefinition,
} from "../models/ISlaPolicyAdministration";
import type { ITicketSlaAggregate } from "../models/ITicketSlaLifecycle";
import type { ISlaCommandActor } from "../models/ISlaControlWorkflow";
import type { SlaTicketWorkflowStatus } from "../models/ISlaControlWorkflow";
import type {
  ISlaNotificationEvaluationIssue,
  ISlaNotificationOutboxRecord,
} from "../models/ISlaNotification";
import SlaControlWorkflowService from "../services/SlaControlWorkflowService";
import SlaNotificationAutomationService from "../services/SlaNotificationAutomationService";
import SlaPolicyAdministrationService from "../services/SlaPolicyAdministrationService";
import { createSlaProjectionCalendar } from "../services/SlaProjectionCalendarFactory";
import SlaResolverService from "../services/SlaResolverService";
import TicketSlaLifecycleService from "../services/TicketSlaLifecycleService";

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

export interface ISlaQueueEvaluationSummary {
  totalTickets: number;
  evaluatedTickets: number;
  skippedTickets: number;
  failedTickets: number;
  createdNotifications: number;
  existingNotifications: number;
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
  if (!serviceRef.current) serviceRef.current = new SlaPolicyAdministrationService();
  if (!resolverRef.current) resolverRef.current = new SlaResolverService();
  if (!lifecycleRef.current) lifecycleRef.current = new TicketSlaLifecycleService();
  if (!controlRef.current) controlRef.current = new SlaControlWorkflowService();
  if (!notificationRef.current) {
    notificationRef.current = new SlaNotificationAutomationService();
  }

  const commandActor: ISlaCommandActor = React.useMemo(() => {
    const role = access?.can(SLA_PERMISSION_ACTION_CODES.catalogManage)
      ? "SlaAdmin"
      : access?.can(SLA_PERMISSION_ACTION_CODES.pauseApprove)
        ? "TeamLead"
        : "SupportEngineer";
    return {
      id: access?.context.userEmail || "",
      displayName: access?.context.userEmail || "SLA user",
      role,
    };
  }, [access]);

  const [policies, setPolicies] =
    React.useState<readonly ISlaPolicyAdministrationRecord[]>([]);
  const [warnings, setWarnings] =
    React.useState<readonly ISlaWarningPolicyDefinition[]>([]);
  const [recipientPermissionSets, setRecipientPermissionSets] =
    React.useState<readonly ISlaRecipientPermissionSetReference[]>([]);
  const [calendars, setCalendars] =
    React.useState<readonly IBusinessCalendar[]>([]);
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
  const [notificationIssues, setNotificationIssues] =
    React.useState<readonly ISlaNotificationEvaluationIssue[]>([]);
  const [notificationEvaluationSummary, setNotificationEvaluationSummary] =
    React.useState<ISlaQueueEvaluationSummary>();
  const [isLoading, setIsLoading] = React.useState(true);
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

  React.useEffect(() => {
    let disposed = false;
    setIsLoading(true);
    setError(undefined);
    Promise.all([
      dataSource.load(),
      dataSource.getProjectOptions
        ? dataSource.getProjectOptions()
        : Promise.resolve([]),
      dataSource.loadSeverities
        ? dataSource.loadSeverities()
        : Promise.resolve([]),
    ])
      .then(([snapshot, projectOptions, severities]) => {
        if (disposed) return;
        setPolicies(snapshot.policies);
        setWarnings(snapshot.warnings);
        setRecipientPermissionSets(snapshot.recipientPermissionSets);
        setCalendars(snapshot.calendars);
        setMappings(snapshot.mappings);
        setProjects(projectOptions);
        const configuredSeverities = severities as readonly string[];
        const loadedSeverities = configuredSeverities
          .map((value) => value.trim())
          .filter((value, index, values) => !!value && values.indexOf(value) === index);
        setSeverityOptions(loadedSeverities.length > 0
          ? loadedSeverities
          : Array.from(new Set(snapshot.policies.map((item) => item.severity))));
        setTicketSla(snapshot.ticketSla);
        setTicketSlas(snapshot.ticketSlas || [snapshot.ticketSla]);
        setNotificationLogs(snapshot.notificationLogs);
        setIsLoading(false);
      })
      .catch((caught: unknown) => {
        if (disposed) return;
        setError(thisError(caught, "Không thể tải dữ liệu SLA."));
        setIsLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [dataSource]);

  const canManageCatalog = !!access?.can(SLA_PERMISSION_ACTION_CODES.catalogManage);
  const canOperateSla = !!access?.can(SLA_PERMISSION_ACTION_CODES.ticketOperate);
  const canApprovePause = !!access?.can(SLA_PERMISSION_ACTION_CODES.pauseApprove);
  const canRecalculateSla = !!access?.can(SLA_PERMISSION_ACTION_CODES.recalculate);
  const canManageNotifications = !!access?.can(SLA_PERMISSION_ACTION_CODES.notificationManage);
  const requireCatalogAdmin = React.useCallback(() => {
    if (!canManageCatalog) {
      throw new Error("Bạn không có quyền quản lý danh mục SLA.");
    }
  }, [canManageCatalog]);

  const publish = React.useCallback(async (
    command: ISlaPublishCommand,
  ): Promise<boolean> => {
    try {
      requireCatalogAdmin();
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
  }, [dataSource, requireCatalogAdmin]);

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
      requireCatalogAdmin();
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
  }, [dataSource, requireCatalogAdmin]);

  const saveCalendar = React.useCallback(async (
    calendar: IBusinessCalendar,
  ): Promise<boolean> => {
    try {
      requireCatalogAdmin();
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
  }, [dataSource, requireCatalogAdmin]);

  const saveMapping = React.useCallback(async (
    mapping: ISlaProjectSlaMapping,
  ): Promise<boolean> => {
    try {
      requireCatalogAdmin();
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
  }, [dataSource, requireCatalogAdmin]);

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
  ): Promise<boolean> => {
    try {
      if (!canOperateSla) {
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
  }, [canOperateSla, dataSource]);

  const monitorTicket = React.useCallback(async (): Promise<boolean> =>
    persistTicket(lifecycleRef.current!.evaluate(
      ticketSla,
      new Date(),
      "SLA Monitor",
      projectionCalendar,
    )), [persistTicket, projectionCalendar, ticketSla]);

  const recordFirstResponse = React.useCallback(async (): Promise<boolean> =>
    persistTicket(lifecycleRef.current!.recordFirstResponse(
      ticketSla,
      new Date(),
      "Support Agent",
      projectionCalendar,
    )), [persistTicket, projectionCalendar, ticketSla]);

  const resolveTicket = React.useCallback(async (): Promise<boolean> =>
    persistTicket(lifecycleRef.current!.recordResolved(
      ticketSla,
      new Date(),
      "Support Agent",
      projectionCalendar,
    )), [persistTicket, projectionCalendar, ticketSla]);

  const runControl = React.useCallback(async (
    command: (current: ITicketSlaAggregate) => ITicketSlaAggregate,
  ): Promise<boolean> => {
    try {
      return await persistTicket(command(ticketSla));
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
    })), [commandActor, runControl]);

  const approvePause = React.useCallback((note?: string) =>
    canApprovePause ? runControl((current) => controlRef.current!.approvePause(current, {
      actor: commandActor,
      occurredAt: new Date(),
      note: note || "Approved from SLA control panel",
    })) : Promise.resolve(false), [canApprovePause, commandActor, runControl]);

  const rejectPause = React.useCallback((note: string) => canApprovePause
    ? runControl((current) => controlRef.current!.rejectPause(current, {
      actor: commandActor,
      occurredAt: new Date(),
      note,
    })) : Promise.resolve(false), [canApprovePause, commandActor, runControl]);

  const resumeSla = React.useCallback(() => canApprovePause
    ? runControl((current) => controlRef.current!.resume(current, {
      ticketStatus: "InProgress",
      actor: commandActor,
      occurredAt: new Date(),
      calendar: projectionCalendar,
    })) : Promise.resolve(false), [canApprovePause, commandActor, projectionCalendar, runControl]);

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
      ));
    } catch (caught) {
      setError(thisError(caught, "Không thể recalculation SLA."));
      return false;
    }
  }, [calendars, canRecalculateSla, commandActor, dataSource, projectionCalendar, runControl, selectedPolicy, ticketSla.snapshot.projection?.policy.id]);

  const evaluateNotifications = React.useCallback(async (): Promise<ISlaQueueEvaluationSummary | undefined> => {
    try {
      if (!canManageNotifications) {
        throw new Error("Bạn không có quyền ADM để đánh giá hàng đợi thông báo SLA.");
      }
      const asOf = new Date();
      const currentLogs = await dataSource.getNotificationLogs();
      const knownKeys = new Set(currentLogs.map((item) => item.idempotencyKey));
      const issues: ISlaNotificationEvaluationIssue[] = [];
      const summary: ISlaQueueEvaluationSummary = {
        totalTickets: ticketSlas.length,
        evaluatedTickets: 0,
        skippedTickets: 0,
        failedTickets: 0,
        createdNotifications: 0,
        existingNotifications: 0,
        issueCount: 0,
      };

      for (const aggregate of ticketSlas) {
        const projection = aggregate.snapshot.projection;
        const rules = projection
          ? warnings.filter((warning) => warning.isActive && warning.slaDefinitionId === projection.policy.id)
          : [];
        if (!projection || aggregate.snapshot.actuals.resolvedAt || projection.pauseReason || !rules.length) {
          summary.skippedTickets += 1;
          continue;
        }
        try {
          const calendar = getProjectionCalendar(aggregate);
          if (projection.calendarType === "BusinessHours" && !calendar) {
            throw new Error("Lịch tính SLA chưa có khung giờ hợp lệ.");
          }
          const readModel = lifecycleRef.current!.toReadModel(aggregate, asOf, calendar);
          const permissionSetIds = Array.from(new Set(rules.reduce<number[]>((ids, warning) =>
            ids.concat(warning.recipientPermissionSets.map((item) => item.id)), [])));
          const recipients = await dataSource.getNotificationRecipients(
            aggregate.snapshot.ticketId,
            permissionSetIds,
          );
          const evaluation = notificationRef.current!.evaluate({
            aggregate,
            readModel,
            rules,
            recipients,
            asOf,
          });
          summary.evaluatedTickets += 1;
          issues.push(...evaluation.issues);
          for (const candidate of evaluation.candidates) {
            if (knownKeys.has(candidate.idempotencyKey)) {
              summary.existingNotifications += 1;
              continue;
            }
            await dataSource.appendNotificationIfAbsent(candidate);
            knownKeys.add(candidate.idempotencyKey);
            summary.createdNotifications += 1;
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
      summary.issueCount = issues.length;
      setNotificationLogs(await dataSource.getNotificationLogs());
      setNotificationIssues(issues);
      setNotificationEvaluationSummary(summary);
      setError(undefined);
      return summary;
    } catch (caught) {
      setError(thisError(caught, "Không thể đánh giá hàng đợi thông báo SLA."));
      return undefined;
    }
  }, [canManageNotifications, dataSource, getProjectionCalendar, ticketSlas, warnings]);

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
      setNotificationLogs(await dataSource.getNotificationLogs());
      setError(undefined);
      return true;
    } catch (caught) {
      setError(thisError(caught, "Không thể cập nhật notification."));
      return false;
    }
  }, [canManageNotifications, dataSource, notificationLogs]);

  const markNotificationSent = React.useCallback((key: string) =>
    updateNotification(key, (record) =>
      notificationRef.current!.markSent(record, new Date())),
  [updateNotification]);

  const failNotification = React.useCallback((key: string) =>
    updateNotification(key, (record) =>
      notificationRef.current!.markFailed(
        record,
        "Notification delivery failed",
        new Date(),
      )),
  [updateNotification]);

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
    recipientPermissionSets,
    calendars,
    mappings,
    projects,
    severityOptions,
    ticketSla,
    ticketSlaItems,
    ticketSlaReadModel,
    selectTicketSla,
    notificationLogs,
    notificationIssues,
    notificationEvaluationSummary,
    nextSlaActionAt,
    commandActor,
    canManageCatalog,
    canOperateSla,
    canApprovePause,
    canRecalculateSla,
    canManageNotifications,
    isLoading,
    error,
    policyHistory,
    publish,
    refreshDefinitions,
    openPolicyHistory,
    retryPolicyHistory,
    closePolicyHistory,
    archive,
    saveWarning,
    saveCalendar,
    saveMapping,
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
    markNotificationSent,
    failNotification,
    replayNotification,
  };
};

const thisError = (caught: unknown, fallback: string): string =>
  caught instanceof Error ? caught.message : fallback;
