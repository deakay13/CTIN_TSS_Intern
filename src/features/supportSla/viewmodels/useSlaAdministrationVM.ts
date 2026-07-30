import * as React from "react";

import type { ISupportAccess } from "@features/supportAccess";

import type { IBusinessCalendar } from "../models/IBusinessCalendar";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaWarningPolicyDefinition,
} from "../models/ISlaPolicyAdministration";
import type { ITicketSlaAggregate } from "../models/ITicketSlaLifecycle";
import type { ISlaCommandActor } from "../models/ISlaControlWorkflow";
import SlaControlWorkflowService from "../services/SlaControlWorkflowService";
import SlaPolicyAdministrationService from "../services/SlaPolicyAdministrationService";
import SlaResolverService from "../services/SlaResolverService";
import TicketSlaLifecycleService from "../services/TicketSlaLifecycleService";

const SEED_POLICY: ISlaPolicyAdministrationRecord = {
  id: 1,
  code: "SLA-CRIT",
  name: "Critical 24x7",
  severity: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01",
  priority: 10,
  isDefault: false,
  version: 1,
  status: "Published",
};
const SEED_WARNING: ISlaWarningPolicyDefinition = {
  id: 1,
  slaDefinitionId: 1,
  milestone: "Response",
  thresholdPercent: 50,
  action: "Warn",
  recipients: ["Assignee", "Team Lead"],
  isActive: true,
};
const SEED_CALENDAR: IBusinessCalendar = {
  id: 1,
  code: "VN-BUSINESS",
  name: "Giờ hành chính Việt Nam",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [{ weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 }],
  holidays: [],
  isActive: true,
};
const SEED_MAPPING: ISlaProjectSlaMapping = {
  id: 1,
  projectId: 1,
  severity: "Critical",
  slaDefinitionId: 1,
  priority: 10,
  effectiveFrom: "2026-01-01",
  isDefault: false,
};
const RECALC_POLICY: ISlaPolicyAdministrationRecord = {
  ...SEED_POLICY,
  id: 2,
  name: "Critical 24x7 v2",
  responseMinutes: 20,
  resolutionMinutes: 360,
  effectiveFrom: "2026-07-01",
  version: 2,
};
const RECALC_MAPPING: ISlaProjectSlaMapping = {
  ...SEED_MAPPING,
  id: 2,
  slaDefinitionId: 2,
  effectiveFrom: "2026-07-01",
};

export const useSlaAdministrationVM = (access?: ISupportAccess) => {
  const serviceRef = React.useRef<SlaPolicyAdministrationService>();
  const lifecycleRef = React.useRef<TicketSlaLifecycleService>();
  const controlRef = React.useRef<SlaControlWorkflowService>();
  if (!serviceRef.current) serviceRef.current = new SlaPolicyAdministrationService();
  if (!lifecycleRef.current) lifecycleRef.current = new TicketSlaLifecycleService();
  if (!controlRef.current) controlRef.current = new SlaControlWorkflowService();
  const commandActor: ISlaCommandActor = React.useMemo(() => {
    const role = access && access.roles.indexOf("OperationsManager") !== -1
      ? "SlaAdmin"
      : access && access.roles.indexOf("RegionalLead") !== -1
        ? "TeamLead"
        : "SupportEngineer";
    return {
      id: access?.email || "standalone-admin",
      displayName: access?.displayName || "Standalone SLA Admin",
      role: access ? role : "SlaAdmin",
    };
  }, [access]);

  const [policies, setPolicies] = React.useState<readonly ISlaPolicyAdministrationRecord[]>([SEED_POLICY]);
  const [warnings, setWarnings] = React.useState<readonly ISlaWarningPolicyDefinition[]>([SEED_WARNING]);
  const [calendars, setCalendars] = React.useState<readonly IBusinessCalendar[]>([SEED_CALENDAR]);
  const [mappings, setMappings] = React.useState<readonly ISlaProjectSlaMapping[]>([SEED_MAPPING]);
  const [ticketSla, setTicketSla] = React.useState<ITicketSlaAggregate>(() => lifecycleRef.current!.start({
    ticketId: 1001,
    ticketCode: "TSS-202607-1001",
    projectId: 1,
    severity: "Critical",
    openedAt: new Date(),
    actor: "System",
    policies: [SEED_POLICY],
    mappings: [SEED_MAPPING],
  }));
  const [error, setError] = React.useState<string>();
  const canManageCatalog = commandActor.role === "SlaAdmin";
  const requireCatalogAdmin = React.useCallback(() => {
    if (!canManageCatalog) throw new Error("Actor is not authorized to manage the SLA catalog.");
  }, [canManageCatalog]);

  const publish = React.useCallback((draft: ISlaPolicyDraftInput) => {
    try {
      requireCatalogAdmin();
      const published = serviceRef.current!.publish(draft, policies);
      setPolicies((current) => [...current, { ...published, id: Date.now() }]);
      setError(undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể publish SLA.");
    }
  }, [policies, requireCatalogAdmin]);
  const archive = React.useCallback((id: number) => {
    try {
      requireCatalogAdmin();
      setPolicies((current) => current.map((item) => item.id === id ? { ...item, status: "Archived" } : item));
      setError(undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể archive SLA.");
    }
  }, [requireCatalogAdmin]);
  const saveWarning = React.useCallback((warning: Omit<ISlaWarningPolicyDefinition, "id">) => {
    try {
      requireCatalogAdmin();
      serviceRef.current!.validateWarning(warning);
      setWarnings((current) => [...current, { ...warning, id: Date.now() }]);
      setError(undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể lưu warning policy.");
    }
  }, [requireCatalogAdmin]);
  const saveCalendar = React.useCallback((calendar: IBusinessCalendar) => {
    try {
      requireCatalogAdmin();
      new SlaResolverService().validateCalendar(calendar);
      setCalendars((current) => [...current.filter((item) => item.id !== calendar.id), calendar]);
      setError(undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể lưu calendar.");
    }
  }, [requireCatalogAdmin]);
  const saveMapping = React.useCallback((mapping: Omit<ISlaProjectSlaMapping, "id">) => {
    try {
      requireCatalogAdmin();
      setMappings((current) => [...current, { ...mapping, id: Date.now() }]);
      setError(undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể lưu SLA mapping.");
    }
  }, [requireCatalogAdmin]);
  const preview = React.useCallback(
    (projectId: number, severity: "Critical" | "High" | "Medium" | "Low") =>
      new SlaResolverService().resolve(projectId, severity, new Date(), policies, mappings),
    [mappings, policies],
  );
  const monitorTicket = React.useCallback(() => {
    setTicketSla((current) => lifecycleRef.current!.evaluate(current, new Date(), "SLA Monitor"));
  }, []);
  const recordFirstResponse = React.useCallback(() => {
    setTicketSla((current) => lifecycleRef.current!.recordFirstResponse(current, new Date(), "Support Agent"));
  }, []);
  const resolveTicket = React.useCallback(() => {
    setTicketSla((current) => lifecycleRef.current!.recordResolved(current, new Date(), "Support Agent"));
  }, []);
  const runControl = React.useCallback((command: (current: ITicketSlaAggregate) => ITicketSlaAggregate): boolean => {
    try {
      setTicketSla(command(ticketSla));
      setError(undefined);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể cập nhật SLA.");
      return false;
    }
  }, [ticketSla]);
  const requestPause = React.useCallback((reason: string) => runControl((current) =>
    controlRef.current!.requestPause(current, {
      ticketStatus: "WaitingCustomer",
      reason,
      actor: commandActor,
      occurredAt: new Date(),
    })), [commandActor, runControl]);
  const approvePause = React.useCallback(() => runControl((current) =>
    controlRef.current!.approvePause(current, {
      actor: commandActor,
      occurredAt: new Date(),
      note: "Approved from SLA control panel",
    })), [commandActor, runControl]);
  const rejectPause = React.useCallback((note: string) => runControl((current) =>
    controlRef.current!.rejectPause(current, {
      actor: commandActor,
      occurredAt: new Date(),
      note,
    })), [commandActor, runControl]);
  const resumeSla = React.useCallback(() => runControl((current) =>
    controlRef.current!.resume(current, {
      ticketStatus: "InProgress",
      actor: commandActor,
      occurredAt: new Date(),
    })), [commandActor, runControl]);
  const recalculateSla = React.useCallback((reason: string) => runControl((current) =>
    controlRef.current!.recalculate(current, {
      ticketStatus: "InProgress",
      reason,
      actor: commandActor,
      occurredAt: new Date(),
      policies: [RECALC_POLICY],
      mappings: [RECALC_MAPPING],
    })), [commandActor, runControl]);
  const ticketSlaReadModel = lifecycleRef.current.toReadModel(ticketSla, new Date());

  return {
    policies,
    warnings,
    calendars,
    mappings,
    ticketSla,
    ticketSlaReadModel,
    error,
    publish,
    archive,
    saveWarning,
    saveCalendar,
    saveMapping,
    preview,
    monitorTicket,
    recordFirstResponse,
    resolveTicket,
    commandActor,
    canManageCatalog,
    requestPause,
    approvePause,
    rejectPause,
    resumeSla,
    recalculateSla,
  };
};
