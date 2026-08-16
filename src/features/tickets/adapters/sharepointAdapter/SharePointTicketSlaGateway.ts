import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE,
  ENV_TSS_BUSINESS_CALENDAR_PERIODS_CALENDAR_LOOKUP_FIELD,
  ENV_TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE,
  ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE,
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { resolveSharePointLookupInternalName } from "@features/supportSla/repositories/SharePointLookupFieldResolver";

import type { ITicketReadModel, ITicketSlaSnapshot } from "../../contracts/ITicketContracts";
import type { ITicketSlaGateway } from "../../contracts/ITicketDependencyGateways";
import type { ITicketProjectSlaCoverage } from "../TicketUiAdapters";
import { ticketDiagnosticWarn } from "../../services/ticketDiagnostics";

interface ILookup { Id?: number; }
interface IWorkingPeriod { readonly weekday: number; readonly startMinuteOfDay: number; readonly endMinuteOfDay: number; }
interface IWorkingCalendar { readonly timeZone: string; readonly holidays: ReadonlySet<string>; readonly specialWorkdays: ReadonlySet<string>; readonly periods: readonly IWorkingPeriod[]; readonly defaultPeriods: readonly IWorkingPeriod[]; }
interface ILocalParts { readonly year: number; readonly month: number; readonly day: number; readonly hour: number; readonly minute: number; readonly minuteOfDay: number; readonly weekday: number; }
interface ISlaMappingRow { Id: number; ProjectId?: ILookup; ProjectIdId?: unknown; SeverityId?: ILookup; SeverityIdId?: unknown; SlaDefinitionId?: ILookup; SlaDefinitionIdId?: unknown; EffectiveFrom?: unknown; EffectiveTo?: unknown; Created?: unknown; Priority?: unknown; }
interface ISlaDefinitionRow { Id: number; SeverityId?: ILookup; SeverityIdId?: unknown; SlaCode?: unknown; OData__UIVersionString?: unknown; Status?: unknown; ResponseMinutes?: unknown; OnsiteMinutes?: unknown; WorkaroundMinutes?: unknown; ResolutionMinutes?: unknown; CalendarId?: ILookup; CalendarIdId?: unknown; }
interface IProjectSlaRow { Id: number; SlaDefinitionId?: ILookup; SlaDefinitionIdId?: unknown; }
interface ISeverityRow { Id?: unknown; SeverityCode?: unknown; Level?: unknown; }
interface ISlaCreatedRow { Id?: unknown; }
interface ITicketSlaRow { Id: number; TicketId?: ILookup; TicketIdId?: unknown; SLADefinitionId?: ILookup; SLADefinitionIdId?: unknown; PolicyRevisionLabel?: unknown; ResponseDueAt?: unknown; OnsiteDueAt?: unknown; WorkaroundDueAt?: unknown; ResolutionDueAt?: unknown; SlaStatus?: unknown; ResponseMinutesActual?: unknown; ResolutionMinutesActual?: unknown; }
interface ISlaEventRow { Id?: number; EventType?: string; IdempotencyKey?: string; PreviousValueJson?: string; NewValueJson?: string; OccurredAt?: string; }
interface ISlaEventIdentityRow { Id?: number; }
interface ICalendarRow { Id: number; Title?: string; CalendarCode?: unknown; CalendarName?: unknown; TimeZoneId?: unknown; Status?: unknown; }
interface ICalendarDayRow { Id?: number; CalendarId?: ILookup; CalendarIdId?: unknown; Date?: unknown; DayType?: unknown; }
interface ICalendarPeriodRow { Id?: number; Weekday?: unknown; StartMinuteOfDay?: unknown; EndMinuteOfDay?: unknown; PeriodOrder?: unknown; }
interface ITicketCreatedRow { Id: number; Created?: unknown; }

export interface ITicketSlaConfigurationPreview {
  readonly policyCode: string;
  readonly policyRevisionLabel: string;
  readonly policyVersion?: number;
  readonly responseMinutes: number;
  readonly onsiteMinutes?: number;
  readonly workaroundMinutes?: number;
  readonly resolutionMinutes?: number;
}

interface ISlaResolutionInput {
  readonly projectId: number;
  readonly severityId?: number;
  readonly createdAt: Date;
}

interface IResolvedSlaDefinition {
  readonly mapping?: ISlaMappingRow;
  readonly definition: ISlaDefinitionRow;
}

export class SharePointTicketSlaGateway extends ListRepository implements ITicketSlaGateway {
  private periodCalendarLookupFieldPromise?: Promise<string>;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async start(ticket: ITicketReadModel): Promise<ITicketSlaSnapshot> {
    const existing = await this.getTicketSla(ticket.id);
    if (existing) return this.snapshotFromRow(existing.row, existing.definition);

    const prepared = await this.prepareConfiguration(ticket);
    const resolved = prepared.resolved;
    const snapshot = prepared.snapshot;
    const slaList = this.requiredList(ENV_TSS_TICKET_SLA_LIST_TITLE, "TSS_TICKET_SLA_LIST_TITLE");
    const created = await this.addItem<ISlaCreatedRow>(slaList, {
      TicketIdId: ticket.id,
      SLADefinitionIdId: resolved.definition.Id,
      PolicyRevisionLabel: snapshot.policyRevisionLabel,
      ResponseDueAt: snapshot.responseDueAt?.toISOString(),
      OnsiteDueAt: snapshot.onsiteDueAt?.toISOString(),
      WorkaroundDueAt: snapshot.workaroundDueAt?.toISOString(),
      ResolutionDueAt: snapshot.resolutionDueAt?.toISOString(),
      SlaStatus: "On Track",
    });
    const slaId = this.requiredNumber(created.Id, "TSS_TicketSLA.Id");
    await this.addEvent(ticket.id, slaId, "START", `${ticket.id}:START`, undefined, {
      policyCode: this.requiredText(resolved.definition.SlaCode, "SLADefinition.SlaCode"),
      policyRevisionLabel: snapshot.policyRevisionLabel,
      responseDueAt: snapshot.responseDueAt,
      onsiteDueAt: snapshot.onsiteDueAt,
      workaroundDueAt: snapshot.workaroundDueAt,
      resolutionDueAt: snapshot.resolutionDueAt,
    }, ticket.createdAt);
    return snapshot;
  }

  public async validateConfiguration(ticket: ITicketReadModel): Promise<ITicketSlaSnapshot> {
    return (await this.prepareConfiguration(ticket)).snapshot;
  }

  public async preview(input: { projectId: number; severityId: number; occurredAt?: Date }): Promise<ITicketSlaConfigurationPreview> {
    const prepared = await this.prepareConfiguration({
      projectId: input.projectId,
      severityId: input.severityId,
      createdAt: input.occurredAt || new Date(),
    });
    const definition = prepared.resolved.definition;
    return {
      policyCode: this.requiredText(definition.SlaCode, "SLADefinition.SlaCode"),
      policyRevisionLabel: this.definitionRevisionLabel(definition),
      policyVersion: this.compatibilityVersion(
        this.definitionRevisionLabel(definition),
      ),
      responseMinutes: this.requiredNumber(definition.ResponseMinutes, "SLADefinition.ResponseMinutes"),
      onsiteMinutes: this.optionalNumber(definition.OnsiteMinutes),
      workaroundMinutes: this.optionalNumber(definition.WorkaroundMinutes),
      resolutionMinutes: this.optionalNumber(definition.ResolutionMinutes),
    };
  }

  public async getProjectCoverage(input: { projectId: number; occurredAt?: Date }): Promise<ITicketProjectSlaCoverage> {
    const occurredAt = input.occurredAt || new Date();
    const mappingList = this.requiredList(ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE, "TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE");
    const mappings = await this.getAllItems<ISlaMappingRow>(mappingList, {
      select: ["Id", "ProjectId/Id", "SeverityId/Id", "SlaDefinitionId/Id", "EffectiveFrom", "EffectiveTo", "Created", "Priority"],
      expand: ["ProjectId", "SeverityId", "SlaDefinitionId"],
      filter: `ProjectIdId eq ${input.projectId}`,
      top: 200,
    });
    const issues: ITicketProjectSlaCoverage["issues"][number][] = [];
    const candidatesBySeverity = new Map<number, { mapping: ISlaMappingRow; definition: ISlaDefinitionRow }[]>();
    const effectiveMappingSeverityIds = new Set<number>();
    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    await Promise.all(mappings.map(async (mapping) => {
      const mappingSeverityId = this.lookupId(mapping.SeverityId, mapping.SeverityIdId);
      if (!mappingSeverityId) {
        issues.push({ code: "NoMapping", message: `SLA mapping #${mapping.Id} is missing SeverityId.` });
        return;
      }
      let from: Date;
      let to: Date;
      try {
        from = this.mappingEffectiveFrom(mapping);
        to = this.mappingEffectiveTo(mapping);
      } catch (error) {
        issues.push({ severityId: mappingSeverityId, code: "NotEffective", message: error instanceof Error ? error.message : String(error) });
        return;
      }
      if (from.getTime() > occurredAt.getTime() || occurredAt.getTime() > to.getTime()) {
        issues.push({ severityId: mappingSeverityId, code: "NotEffective", message: `No effective SLA mapping exists for Project #${input.projectId}${mappingSeverityId ? ` and Severity #${mappingSeverityId}` : ""} at ${occurredAt.toISOString()}.` });
        return;
      }
      effectiveMappingSeverityIds.add(mappingSeverityId);
      const definitionId = this.lookupId(mapping.SlaDefinitionId, mapping.SlaDefinitionIdId);
      if (!definitionId) {
        issues.push({ severityId: mappingSeverityId, code: "NotPublished", message: "SLA mapping is missing SlaDefinitionId." });
        return;
      }
      const definition = await this.getItemById<ISlaDefinitionRow>(definitionList, definitionId, {
        select: this.definitionSelectFields(),
        expand: ["SeverityId", "CalendarId"],
      });
      if (!definition || definition.Status !== "Published") {
        issues.push({ severityId: mappingSeverityId, code: "NotPublished", message: `SLA Definition #${definitionId} is not Published.` });
        return;
      }
      if (!this.lookupId(definition.CalendarId, definition.CalendarIdId)) {
        issues.push({ severityId: mappingSeverityId, code: "MissingCalendar", message: `SLA Definition #${definitionId} has no CalendarId.` });
        return;
      }
      try {
        this.requiredText(definition.SlaCode, "SLADefinition.SlaCode");
        this.definitionRevisionLabel(definition);
        this.requiredNumber(definition.ResponseMinutes, "SLADefinition.ResponseMinutes");
      } catch (error) {
        issues.push({ severityId: mappingSeverityId, code: "NotPublished", message: error instanceof Error ? error.message : String(error) });
        return;
      }
      const candidates = candidatesBySeverity.get(mappingSeverityId) || [];
      candidates.push({ mapping, definition });
      candidatesBySeverity.set(mappingSeverityId, candidates);
    }));

    const selected = new Map<number, ISlaDefinitionRow>();
    candidatesBySeverity.forEach((candidates, severityId) => {
      const choice = this.chooseBestCandidate(candidates, input.projectId, severityId);
      if (choice.error) {
        issues.push({ severityId, code: "PriorityConflict", message: choice.error });
        return;
      }
      if (choice.candidate) selected.set(severityId, choice.candidate.definition);
    });

    if (selected.size === 0 && effectiveMappingSeverityIds.size === 0) {
      const defaultDefinition = await this.getProjectDefaultDefinition(input.projectId);
      if (!defaultDefinition) {
        issues.push({ code: "NoMapping", message: `Project #${input.projectId} has no valid SLA mapping or default SLA Definition.` });
      } else if (defaultDefinition.Status !== "Published") {
        issues.push({ code: "NotPublished", message: `Project #${input.projectId} default SLA Definition #${defaultDefinition.Id} is not Published.` });
      } else {
        const defaultSeverityId = this.lookupId(defaultDefinition.SeverityId, defaultDefinition.SeverityIdId);
        if (!defaultSeverityId) {
          issues.push({ code: "SeverityMismatch", message: `Project #${input.projectId} default SLA Definition #${defaultDefinition.Id} has no SeverityId.` });
        } else if (!this.lookupId(defaultDefinition.CalendarId, defaultDefinition.CalendarIdId)) {
          issues.push({ severityId: defaultSeverityId, code: "MissingCalendar", message: `Project default SLA Definition #${defaultDefinition.Id} has no CalendarId.` });
        } else {
          try {
            this.validateDefinitionMetadata(defaultDefinition);
            selected.set(defaultSeverityId, defaultDefinition);
          } catch (error) {
            issues.push({ severityId: defaultSeverityId, code: "NotPublished", message: error instanceof Error ? error.message : String(error) });
          }
        }
      }
    }

    const severityList = this.requiredList(ENV_TSS_SEVERITY_LIST_TITLE, "TSS_SEVERITY_LIST_TITLE");
    const severityRows = await this.getAllItems<ISeverityRow>(severityList, {
      select: ["Id", "SeverityCode", "Level"],
      top: 200,
    });
    const severityById = new Map<number, ISeverityRow>();
    severityRows.forEach((row) => {
      const id = this.lookupId(row, row.Id);
      if (id) severityById.set(id, row);
    });
    const severities = Array.from(selected.keys()).sort((a, b) => a - b).flatMap((id) => {
      const row = severityById.get(id);
      if (!row) {
        issues.push({ severityId: id, code: "NoMapping", message: `Severity #${id} was not found.` });
        return [];
      }
      const code = this.requiredText(row.SeverityCode, "Severity.SeverityCode");
      const level = this.requiredText(row.Level, "Severity.Level");
      return [{ id, code, level }];
    });
    return { projectId: input.projectId, severities, issues };
  }

  public async signalMilestone(ticketId: number, milestone: string, occurredAt: Date): Promise<void> {
    const existing = await this.getTicketSla(ticketId);
    if (!existing) throw new Error(`Ticket #${ticketId} has no persisted SLA row.`);
    const events = await this.getEvents(existing.row.Id);
    const alreadyRecorded = events.some((event) => this.eventMilestone(event.NewValueJson) === milestone);
    if (alreadyRecorded) return;
    const patch: Record<string, unknown> = {};
    const calendar = await this.getCalendar(this.requiredLookupId(existing.definition.CalendarId, existing.definition.CalendarIdId, "SLADefinition.CalendarId"));
    const createdAt = await this.getTicketCreatedAt(ticketId);
    if (milestone === "FirstResponse" && existing.row.ResponseMinutesActual == null) {
      patch.ResponseMinutesActual = this.businessMinutesBetween(createdAt, occurredAt, calendar);
    }
    if ((milestone === "Resolved" || milestone === "Closed") && existing.row.ResolutionMinutesActual == null) {
      patch.ResolutionMinutesActual = this.businessMinutesBetween(createdAt, occurredAt, calendar);
    }
    let terminalState: "Met" | "Breached" | undefined;
    if (milestone === "Resolved" || milestone === "Closed") {
      const resolutionDueAt = this.optionalDate(existing.row.ResolutionDueAt);
      terminalState = !resolutionDueAt || occurredAt <= resolutionDueAt ? "Met" : "Breached";
      patch.SlaStatus = terminalState === "Met" ? "Met" : "Breached";
    }
    if (Object.keys(patch).length) await this.updateItem(this.requiredList(ENV_TSS_TICKET_SLA_LIST_TITLE, "TSS_TICKET_SLA_LIST_TITLE"), existing.row.Id, patch);
    const eventState = terminalState || "MET";
    await this.addEvent(
      ticketId,
      existing.row.Id,
      terminalState === "Breached" ? "BREACH" : "MET",
      `${ticketId}:${milestone}:${eventState}`,
      existing.row.SlaStatus,
      terminalState ? { milestone, state: terminalState } : { milestone },
      occurredAt,
    );
  }

  public async pause(ticketId: number, reason: string, occurredAt: Date): Promise<void> {
    const existing = await this.getTicketSla(ticketId);
    if (!existing) throw new Error(`Ticket #${ticketId} has no persisted SLA row.`);
    const requestKey = `${ticketId}:pause:${occurredAt.toISOString()}`;
    // TKT changes its own workflow status to Waiting before calling this
    // gateway. SLA must retain that linkage but leave the decision pending;
    // Team Lead/SlaAdmin will approve it from the SLA control panel.
    await this.addEvent(
      ticketId,
      existing.row.Id,
      "PAUSE",
      requestKey,
      { state: existing.row.SlaStatus },
      {
        event: {
          type: "SLA_PAUSE_REQUESTED",
          actor: "TKT",
          state: "OnTrack",
          detail: reason,
        },
        snapshot: {
          state: "OnTrack",
          pauseReason: null,
          activePause: {
            requestKey,
            status: "PendingApproval",
            ticketStatus: "WaitingCustomer",
            reason,
            requestedBy: {
              id: "tkt-gateway-tkt",
              displayName: "TKT",
              role: "SupportEngineer",
            },
            requestedAt: occurredAt.toISOString(),
          },
          pauseHistory: [],
          actuals: {},
        },
      },
      occurredAt,
    );
  }

  public async resume(ticketId: number, occurredAt: Date): Promise<void> {
    const existing = await this.getTicketSla(ticketId);
    if (!existing) throw new Error(`Ticket #${ticketId} has no persisted SLA row.`);
    await this.addEvent(ticketId, existing.row.Id, "RESUME", `${ticketId}:RESUME:${occurredAt.toISOString()}`, existing.row.SlaStatus, undefined, occurredAt);
  }

  private async prepareConfiguration(input: ISlaResolutionInput): Promise<{
    resolved: IResolvedSlaDefinition;
    snapshot: ITicketSlaSnapshot;
  }> {
    const resolved = await this.resolveDefinition(input);
    const calendar = await this.getCalendar(this.requiredLookupId(resolved.definition.CalendarId, resolved.definition.CalendarIdId, "SLADefinition.CalendarId"));
    return {
      resolved,
      snapshot: {
        policyCode: this.requiredText(resolved.definition.SlaCode, "SLADefinition.SlaCode"),
        policyRevisionLabel: this.definitionRevisionLabel(resolved.definition),
        policyVersion: this.compatibilityVersion(
          this.definitionRevisionLabel(resolved.definition),
        ),
        state: "OnTrack",
        responseDueAt: this.addBusinessMinutes(input.createdAt, this.requiredNumber(resolved.definition.ResponseMinutes, "SLADefinition.ResponseMinutes"), calendar),
        onsiteDueAt: this.optionalBusinessMinutes(input.createdAt, resolved.definition.OnsiteMinutes, calendar),
        workaroundDueAt: this.optionalBusinessMinutes(input.createdAt, resolved.definition.WorkaroundMinutes, calendar),
        resolutionDueAt: this.optionalBusinessMinutes(input.createdAt, resolved.definition.ResolutionMinutes, calendar),
      },
    };
  }

  private async resolveDefinition(input: ISlaResolutionInput): Promise<IResolvedSlaDefinition> {
    if (!input.severityId) throw new Error("Ticket has no SeverityId for SLA resolution.");
    const mappingList = this.requiredList(ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE, "TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE");
    const mappings = await this.getAllItems<ISlaMappingRow>(mappingList, {
      select: ["Id", "ProjectId/Id", "SeverityId/Id", "SlaDefinitionId/Id", "EffectiveFrom", "EffectiveTo", "Created", "Priority"],
      expand: ["ProjectId", "SeverityId", "SlaDefinitionId"],
      filter: `ProjectIdId eq ${input.projectId}`,
      top: 200,
    });
    const severityMappings = mappings.filter((mapping) => this.lookupId(mapping.SeverityId, mapping.SeverityIdId) === input.severityId);
    const effective = severityMappings.filter((mapping) => {
      const from = this.mappingEffectiveFrom(mapping);
      const to = this.mappingEffectiveTo(mapping);
      return from.getTime() <= input.createdAt.getTime() && input.createdAt.getTime() <= to.getTime();
    });
    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    const definitions = await Promise.all(effective.map(async (mapping): Promise<{ mapping: ISlaMappingRow; definition?: ISlaDefinitionRow }> => {
      const definitionId = this.lookupId(mapping.SlaDefinitionId, mapping.SlaDefinitionIdId);
      if (!definitionId) return { mapping };
      const definition = await this.getItemById<ISlaDefinitionRow>(definitionList, definitionId, {
        select: this.definitionSelectFields(),
        expand: ["SeverityId", "CalendarId"],
      });
      return { mapping, definition };
    }));
    const published = definitions.filter((item): item is { mapping: ISlaMappingRow; definition: ISlaDefinitionRow } => item.definition?.Status === "Published");
    if (published.length) {
      const choice = this.chooseBestCandidate(published, input.projectId, input.severityId);
      if (!choice.candidate) throw new Error(choice.error || `No valid SLA mapping is configured for Project #${input.projectId} and Severity #${input.severityId}.`);
      this.validateDefinitionMetadata(choice.candidate.definition);
      return { mapping: choice.candidate.mapping, definition: choice.candidate.definition };
    }
    if (effective.length) {
      throw new Error(`Effective SLA mapping for Project #${input.projectId} and Severity #${input.severityId} does not reference a Published SLA Definition.`);
    }

    const defaultDefinition = await this.getProjectDefaultDefinition(input.projectId);
    const defaultSeverityId = defaultDefinition && this.lookupId(defaultDefinition.SeverityId, defaultDefinition.SeverityIdId);
    if (!defaultDefinition || defaultDefinition.Status !== "Published" || defaultSeverityId !== input.severityId) {
      if (severityMappings.length) {
        throw new Error(`No effective SLA mapping exists for Project #${input.projectId} and Severity #${input.severityId} at ${input.createdAt.toISOString()}, and no matching Project default SLA is available.`);
      }
      throw new Error(`No Published SLA Definition maps Project #${input.projectId} and Severity #${input.severityId}, including the Project default SLA.`);
    }
    this.validateDefinitionMetadata(defaultDefinition);
    return { definition: defaultDefinition };
  }

  private async getProjectDefaultDefinition(projectId: number): Promise<ISlaDefinitionRow | undefined> {
    const projectList = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const project = await this.getItemById<IProjectSlaRow>(projectList, projectId, {
      select: ["Id", "SlaDefinitionId/Id"],
      expand: ["SlaDefinitionId"],
    });
    const definitionId = project && this.lookupId(project.SlaDefinitionId, project.SlaDefinitionIdId);
    if (!definitionId) return undefined;
    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    return this.getItemById<ISlaDefinitionRow>(definitionList, definitionId, {
      select: this.definitionSelectFields(),
      expand: ["SeverityId", "CalendarId"],
    });
  }

  private validateDefinitionMetadata(definition: ISlaDefinitionRow): void {
    this.requiredText(definition.SlaCode, "SLADefinition.SlaCode");
    this.definitionRevisionLabel(definition);
    this.requiredNumber(definition.ResponseMinutes, "SLADefinition.ResponseMinutes");
    if (!this.lookupId(definition.CalendarId, definition.CalendarIdId)) throw new Error("Published SLA Definition has no CalendarId.");
  }

  private chooseBestCandidate(
    candidates: readonly { mapping: ISlaMappingRow; definition: ISlaDefinitionRow }[],
    projectId: number,
    severityId: number,
  ): { candidate?: { mapping: ISlaMappingRow; definition: ISlaDefinitionRow }; error?: string } {
    const priorities: number[] = [];
    for (const candidate of candidates) {
      try {
        priorities.push(this.requiredNumber(candidate.mapping.Priority, "ProjectSLAMapping.Priority"));
      } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) };
      }
    }
    const bestPriority = Math.min(...priorities);
    const best = candidates.filter((_, index) => priorities[index] === bestPriority);
    if (best.length > 1) {
      return { error: `SLA configuration has a Priority tie for Project #${projectId} and Severity #${severityId}.` };
    }
    return { candidate: best[0] };
  }

  private async getTicketSla(ticketId: number): Promise<{ row: ITicketSlaRow; definition: ISlaDefinitionRow } | undefined> {
    const slaList = this.requiredList(ENV_TSS_TICKET_SLA_LIST_TITLE, "TSS_TICKET_SLA_LIST_TITLE");
    const items = await this.getAllItems<ITicketSlaRow>(slaList, {
      select: ["Id", "TicketId/Id", "SLADefinitionId/Id", "PolicyRevisionLabel", "ResponseDueAt", "OnsiteDueAt", "WorkaroundDueAt", "ResolutionDueAt", "SlaStatus", "ResponseMinutesActual", "ResolutionMinutesActual"],
      expand: ["TicketId", "SLADefinitionId"],
      filter: `TicketIdId eq ${ticketId}`,
      top: 2,
    });
    if (items.length > 1) throw new Error(`Ticket #${ticketId} has more than one TSS_TicketSLA row.`);
    const row = items[0];
    if (!row) return undefined;
    const definitionId = this.lookupId(row.SLADefinitionId, row.SLADefinitionIdId);
    if (!definitionId) throw new Error(`Ticket #${ticketId} SLA row has no SLADefinitionId.`);
    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    const definition = await this.getItemById<ISlaDefinitionRow>(definitionList, definitionId, { select: ["Id", "SlaCode", "OData__UIVersionString", "CalendarId/Id"], expand: ["CalendarId"] });
    if (!definition) throw new Error(`SLA Definition #${definitionId} was not found for Ticket #${ticketId}.`);
    return { row, definition };
  }

  private async getEvents(ticketSlaId: number): Promise<readonly ISlaEventRow[]> {
    const listTitle = this.requiredList(ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE, "TSS_TICKET_SLA_EVENTS_LIST_TITLE");
    return this.getAllItems<ISlaEventRow>(listTitle, {
      select: ["Id", "EventType", "IdempotencyKey", "PreviousValueJson", "NewValueJson", "OccurredAt"],
      filter: `TicketSLAIdId eq ${ticketSlaId}`,
      top: 200,
    });
  }

  private async addEvent(ticketId: number, ticketSlaId: number, type: "START" | "PAUSE" | "RESUME" | "BREACH" | "MET", idempotencyKey: string, previousValue: unknown, newValue: unknown, occurredAt: Date): Promise<void> {
    const listTitle = this.requiredList(ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE, "TSS_TICKET_SLA_EVENTS_LIST_TITLE");
    const existing = await this.getAllItems<ISlaEventIdentityRow>(listTitle, { select: ["Id"], filter: `IdempotencyKey eq '${idempotencyKey.replace(/'/g, "''")}'`, top: 2 });
    if (existing.length > 1) throw new Error(`Duplicate SLA event idempotency key '${idempotencyKey}'.`);
    if (existing.length === 1) return;
    await this.addItem(listTitle, {
      TicketIdId: ticketId,
      TicketSLAIdId: ticketSlaId,
      EventType: type,
      OccurredAt: occurredAt.toISOString(),
      IdempotencyKey: idempotencyKey,
      PreviousValueJson: previousValue === undefined ? undefined : JSON.stringify(previousValue),
      NewValueJson: newValue === undefined ? undefined : JSON.stringify(newValue),
    });
  }

  private async getCalendar(calendarId: number | undefined): Promise<IWorkingCalendar> {
    if (!calendarId) throw new Error("SLA CalendarId is missing.");
    const calendars = this.requiredList(ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE, "TSS_BUSINESS_CALENDARS_LIST_TITLE");
    const daysList = this.requiredList(ENV_TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE, "TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE");
    const periodsList = this.requiredList(ENV_TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE, "TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE");
    const periodCalendarLookup = await this.periodCalendarLookupField();
    const [calendar, days, periodRows] = await Promise.all([
      this.getItemById<ICalendarRow>(calendars, calendarId, {
        select: ["Id", "CalendarCode", "CalendarName", "TimeZoneId", "Status"],
      }),
      this.getAllItems<ICalendarDayRow>(daysList, {
        select: ["Id", "CalendarId/Id", "Date", "DayType"],
        expand: ["CalendarId"],
        filter: `CalendarIdId eq ${calendarId}`,
        top: 1000,
      }),
      this.getAllItems<ICalendarPeriodRow>(periodsList, {
        select: [
          "Id",
          `${periodCalendarLookup}/Id`,
          "Weekday",
          "StartMinuteOfDay",
          "EndMinuteOfDay",
          "PeriodOrder",
        ],
        expand: [periodCalendarLookup],
        filter: `${periodCalendarLookup}Id eq ${calendarId}`,
        orderBy: [{ field: "Weekday" }, { field: "PeriodOrder" }],
        top: 1000,
      }),
    ]);
    if (!calendar || typeof calendar.TimeZoneId !== "string" || !calendar.TimeZoneId.trim()) throw new Error(`Business Calendar #${calendarId} is not configured with TimeZoneId.`);
    if (calendar.Status !== "Published") throw new Error(`Business Calendar #${calendarId} is not Published.`);
    const periods = periodRows.map((row) => this.mapWorkingPeriod(row, calendarId));
    if (!periods.length) throw new Error(`Business Calendar #${calendarId} has no working periods.`);
    this.validateWorkingPeriods(periods, calendarId);
    const holidays = new Set<string>();
    const specialWorkdays = new Set<string>();
    days.forEach((day) => {
      if (typeof day.Date !== "string") throw new Error(`Business Calendar #${calendarId} has a day without Date.`);
      const date = day.Date.slice(0, 10);
      if (day.DayType === "Holiday") holidays.add(date);
      if (day.DayType === "SpecialWorkday") specialWorkdays.add(date);
    });
    const defaultWeekday = periods.some((period) => period.weekday === 1)
      ? 1
      : periods[0].weekday;
    return {
      timeZone: calendar.TimeZoneId.trim(),
      holidays,
      specialWorkdays,
      periods,
      defaultPeriods: periods.filter((period) => period.weekday === defaultWeekday),
    };
  }

  private async getTicketCreatedAt(ticketId: number): Promise<Date> {
    const tickets = this.requiredList(ENV_TSS_TICKETS_LIST_TITLE, "TSS_TICKETS_LIST_TITLE");
    const item = await this.getItemById<ITicketCreatedRow>(tickets, ticketId, { select: ["Id", "Created"] });
    const date = item?.Created ? new Date(String(item.Created)) : undefined;
    if (!date || Number.isNaN(date.getTime())) throw new Error(`Ticket #${ticketId} has invalid Created date.`);
    return date;
  }

  private snapshotFromRow(row: ITicketSlaRow, definition: ISlaDefinitionRow): ITicketSlaSnapshot {
    const policyRevisionLabel = this.ticketRevisionLabel(row, definition);
    return {
      policyCode: this.requiredText(definition.SlaCode, "SLADefinition.SlaCode"),
      policyRevisionLabel,
      policyVersion: this.compatibilityVersion(policyRevisionLabel),
      state: this.mapSlaState(row.SlaStatus),
      responseDueAt: this.optionalDate(row.ResponseDueAt),
      onsiteDueAt: this.optionalDate(row.OnsiteDueAt),
      workaroundDueAt: this.optionalDate(row.WorkaroundDueAt),
      resolutionDueAt: this.optionalDate(row.ResolutionDueAt),
    };
  }

  private definitionSelectFields(): string[] {
    return [
      "Id",
      "SeverityId/Id",
      "SlaCode",
      "OData__UIVersionString",
      "Status",
      "ResponseMinutes",
      "OnsiteMinutes",
      "WorkaroundMinutes",
      "ResolutionMinutes",
      "CalendarId/Id",
    ];
  }

  private definitionRevisionLabel(definition: ISlaDefinitionRow): string {
    return this.requiredText(
      definition.OData__UIVersionString,
      "SLADefinition.VersionLabel",
    );
  }

  private ticketRevisionLabel(
    row: ITicketSlaRow,
    definition: ISlaDefinitionRow,
  ): string {
    if (typeof row.PolicyRevisionLabel === "string" &&
      row.PolicyRevisionLabel.trim()) {
      return row.PolicyRevisionLabel.trim();
    }
    ticketDiagnosticWarn(
      `[TKT_SLA_LEGACY_REVISION] Ticket SLA #${row.Id} has no ` +
      "PolicyRevisionLabel; using the current definition VersionLabel until backfill.",
    );
    return this.definitionRevisionLabel(definition);
  }

  private compatibilityVersion(revisionLabel: string): number | undefined {
    const major = Number.parseInt(revisionLabel.split(".")[0], 10);
    return Number.isInteger(major) && major > 0 ? major : undefined;
  }

  private requiredList(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }

  private periodCalendarLookupField(): Promise<string> {
    if (!this.periodCalendarLookupFieldPromise) {
      this.periodCalendarLookupFieldPromise = resolveSharePointLookupInternalName({
        context: this.context,
        siteUrl: ENV_TSS_TARGET_SITE_URL,
        sourceListTitle: ENV_TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE,
        targetListTitle: ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE,
        configuredInternalName: ENV_TSS_BUSINESS_CALENDAR_PERIODS_CALENDAR_LOOKUP_FIELD,
        displayNames: ["CalendarId", "Calendar", "BusinessCalendarId"],
      });
    }
    return this.periodCalendarLookupFieldPromise;
  }

  private mapSlaState(value: unknown): string {
    if (value === "Not Started") return "NotStarted";
    if (value === "On Track") return "OnTrack";
    if (value === "At Risk") return "AtRisk";
    if (value === "Warning") {
      ticketDiagnosticWarn("[TKT_SLA_LEGACY_STATUS_MAPPED] Warning is mapped to AtRisk.");
      return "AtRisk";
    }
    if (value === "Paused") {
      ticketDiagnosticWarn("[TKT_SLA_LEGACY_STATUS_MAPPED] Paused is mapped to OnTrack.");
      return "OnTrack";
    }
    if (value === "Not Configured") return "NotConfigured";
    if (value === "Breached") return "Breached";
    if (value === "Met") return "Met";
    throw new Error(`TSS_TicketSLA has invalid SlaStatus '${String(value)}'.`);
  }

  private optionalDate(value: unknown): Date | undefined {
    if (!value) return undefined;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) throw new Error(`Invalid persisted SLA date '${String(value)}'.`);
    return date;
  }

  private requiredDate(value: unknown, field: string): Date {
    const date = this.optionalDate(value);
    if (!date) throw new Error(`SLA configuration is missing ${field}.`);
    return date;
  }

  private mappingEffectiveFrom(mapping: ISlaMappingRow): Date {
    return this.requiredDate(
      mapping.EffectiveFrom || mapping.Created,
      "ProjectSLAMapping.EffectiveFrom",
    );
  }

  private mappingEffectiveTo(mapping: ISlaMappingRow): Date {
    return this.optionalDate(mapping.EffectiveTo) || new Date("9999-12-31T23:59:59.999Z");
  }

  private requiredNumber(value: unknown, field: string): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) throw new Error(`SLA configuration is missing ${field}.`);
    return number;
  }

  private optionalNumber(value: unknown): number | undefined {
    if (value === undefined || value === null || value === "") return undefined;
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) throw new Error(`SLA configuration has invalid numeric value '${String(value)}'.`);
    return number;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== "string" || !value.trim()) throw new Error(`SLA configuration is missing ${field}.`);
    return value.trim();
  }

  private lookupId(value: unknown, valueId: unknown): number | undefined {
    const lookup = value && typeof value === "object" ? value as ILookup : undefined;
    const id = lookup?.Id ?? valueId;
    const number = typeof id === "number" ? id : Number(id);
    return Number.isInteger(number) && number > 0 ? number : undefined;
  }

  private requiredLookupId(value: unknown, valueId: unknown, field: string): number {
    const id = this.lookupId(value, valueId);
    if (!id) throw new Error(`SLA configuration is missing ${field}.`);
    return id;
  }

  private optionalBusinessMinutes(start: Date, minutes: unknown, calendar: IWorkingCalendar): Date | undefined {
    if (minutes === undefined || minutes === null || minutes === "") return undefined;
    return this.addBusinessMinutes(start, this.requiredNumber(minutes, "SLA milestone minutes"), calendar);
  }

  private addBusinessMinutes(start: Date, minutes: number, calendar: IWorkingCalendar): Date {
    if (minutes < 0) throw new Error("SLA minutes cannot be negative.");
    let cursor = new Date(start.getTime());
    let remaining = minutes;
    for (let guard = 0; remaining > 0 && guard < 10000; guard += 1) {
      const local = this.localParts(cursor, calendar.timeZone);
      const dateKey = this.dateKey(local);
      const periods = this.periodsForDate(local, dateKey, calendar);
      const period = periods.find((candidate) => local.minuteOfDay < candidate.endMinuteOfDay);
      if (!period) {
        cursor = this.moveWallMinutes(cursor, calendar.timeZone, 1440 - local.minuteOfDay);
        continue;
      }
      if (local.minuteOfDay < period.startMinuteOfDay) {
        cursor = this.localToUtc({
          ...local,
          hour: Math.floor(period.startMinuteOfDay / 60),
          minute: period.startMinuteOfDay % 60,
          minuteOfDay: period.startMinuteOfDay,
        }, calendar.timeZone);
        continue;
      }
      const available = period.endMinuteOfDay - local.minuteOfDay;
      const consumed = Math.min(remaining, available);
      cursor = this.moveWallMinutes(cursor, calendar.timeZone, consumed);
      remaining -= consumed;
    }
    if (remaining > 0) throw new Error("Unable to calculate SLA deadline from the configured business calendar.");
    return cursor;
  }

  private businessMinutesBetween(start: Date, end: Date, calendar: IWorkingCalendar): number {
    if (end.getTime() <= start.getTime()) return 0;
    let cursor = new Date(start.getTime());
    let total = 0;
    for (let guard = 0; cursor.getTime() < end.getTime() && guard < 10000; guard += 1) {
      const local = this.localParts(cursor, calendar.timeZone);
      const dateKey = this.dateKey(local);
      const periods = this.periodsForDate(local, dateKey, calendar);
      const period = periods.find((candidate) => local.minuteOfDay < candidate.endMinuteOfDay);
      if (!period) {
        cursor = this.moveWallMinutes(cursor, calendar.timeZone, 1440 - local.minuteOfDay);
        continue;
      }
      if (local.minuteOfDay < period.startMinuteOfDay) {
        cursor = this.localToUtc({
          ...local,
          hour: Math.floor(period.startMinuteOfDay / 60),
          minute: period.startMinuteOfDay % 60,
          minuteOfDay: period.startMinuteOfDay,
        }, calendar.timeZone);
        continue;
      }
      const available = Math.min(period.endMinuteOfDay - local.minuteOfDay, Math.max(1, Math.ceil((end.getTime() - cursor.getTime()) / 60000)));
      total += available;
      cursor = this.moveWallMinutes(cursor, calendar.timeZone, available);
    }
    return total;
  }

  private periodsForDate(
    local: ILocalParts,
    dateKey: string,
    calendar: IWorkingCalendar,
  ): readonly IWorkingPeriod[] {
    if (calendar.holidays.has(dateKey)) return [];
    const configured = calendar.periods.filter((period) => period.weekday === local.weekday);
    if (calendar.specialWorkdays.has(dateKey)) return configured.length ? configured : calendar.defaultPeriods;
    return configured;
  }

  private mapWorkingPeriod(row: ICalendarPeriodRow, calendarId: number): IWorkingPeriod {
    const weekday = this.weekdayIndex(row.Weekday);
    const startMinuteOfDay = this.requiredInteger(row.StartMinuteOfDay, `Business Calendar #${calendarId}.StartMinuteOfDay`);
    const endMinuteOfDay = this.requiredInteger(row.EndMinuteOfDay, `Business Calendar #${calendarId}.EndMinuteOfDay`);
    if (startMinuteOfDay < 0 || endMinuteOfDay > 1440 || startMinuteOfDay >= endMinuteOfDay) {
      throw new Error(`Business Calendar #${calendarId} has an invalid working period.`);
    }
    return { weekday, startMinuteOfDay, endMinuteOfDay };
  }

  private validateWorkingPeriods(periods: readonly IWorkingPeriod[], calendarId: number): void {
    const byWeekday = new Map<number, IWorkingPeriod[]>();
    periods.forEach((period) => {
      const list = byWeekday.get(period.weekday) || [];
      list.push(period);
      byWeekday.set(period.weekday, list);
    });
    byWeekday.forEach((list) => {
      list.sort((left, right) => left.startMinuteOfDay - right.startMinuteOfDay);
      list.forEach((period, index) => {
        const previous = list[index - 1];
        if (previous && previous.endMinuteOfDay > period.startMinuteOfDay) {
          throw new Error(`Business Calendar #${calendarId} has overlapping working periods.`);
        }
      });
    });
  }

  private weekdayIndex(value: unknown): number {
    const index: Readonly<Record<string, number>> = {
      Sunday: 0,
      Monday: 1,
      Tuesday: 2,
      Wednesday: 3,
      Thursday: 4,
      Friday: 5,
      Saturday: 6,
    };
    if (typeof value !== "string" || index[value] === undefined) {
      throw new Error(`Business Calendar has invalid Weekday '${String(value)}'.`);
    }
    return index[value];
  }

  private requiredInteger(value: unknown, field: string): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(number)) throw new Error(`SLA configuration is missing ${field}.`);
    return number;
  }

  private localParts(date: Date, timeZone: string): ILocalParts {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
    const value = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
    const year = value("year");
    const month = value("month");
    const day = value("day");
    const hour = value("hour") % 24;
    const minute = value("minute");
    return { year, month, day, hour, minute, minuteOfDay: hour * 60 + minute, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
  }

  private localToUtc(local: ILocalParts, timeZone: string): Date {
    let candidate = new Date(Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute));
    const target = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
    for (let index = 0; index < 3; index += 1) {
      const actual = this.localParts(candidate, timeZone);
      const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute);
      candidate = new Date(candidate.getTime() + target - actualAsUtc);
    }
    return candidate;
  }

  private moveWallMinutes(date: Date, timeZone: string, minutes: number): Date {
    const local = this.localParts(date, timeZone);
    const wall = new Date(Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute + minutes));
    return this.localToUtc({ ...this.localParts(wall, "UTC"), minuteOfDay: wall.getUTCHours() * 60 + wall.getUTCMinutes(), weekday: wall.getUTCDay() }, timeZone);
  }

  private dateKey(local: ILocalParts): string {
    return `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`;
  }

  private eventMilestone(value: unknown): string | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;
    const normalized = this.decodeHtmlEntities(
      /<[a-z][\s\S]*>/i.test(value) ? this.stripHtml(value) : value,
    );
    if (!normalized) return undefined;
    const parsed = JSON.parse(normalized) as { milestone?: unknown };
    return typeof parsed.milestone === "string" ? parsed.milestone : undefined;
  }

  private stripHtml(value: string): string {
    return value
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .trim();
  }

  private decodeHtmlEntities(value: string): string {
    return value
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&#(\d+);/g, (_match, code: string) => String.fromCharCode(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCharCode(parseInt(code, 16)))
      .trim();
  }
}
