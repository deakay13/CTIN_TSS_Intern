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

import type { ITicketReadModel, ITicketSlaSnapshot } from "../../contracts/ITicketContracts";
import type { ITicketSlaGateway } from "../../contracts/ITicketDependencyGateways";
import type { ITicketProjectSlaCoverage } from "../TicketUiAdapters";
import { ticketDiagnosticWarn } from "../../services/ticketDiagnostics";
import {
  addBusinessMinutes,
  assertWorkingPeriodsDoNotOverlap,
  businessMinutesBetween,
  type IWorkingCalendar,
  type IWorkingPeriod,
  toWorkingPeriod,
} from "./TicketBusinessCalendarCalculator";
import { resolveTicketLookupInternalName } from "./TicketLookupFieldResolver";
import {
  businessCalendarRangeEndDate,
  expandBusinessCalendarDateRange,
} from "@features/supportSla/policies/BusinessCalendarDateRangePolicy";

interface ILookup { Id?: number; Level?: unknown; }
interface ISlaMappingRow {
  Id: number;
  ProjectId?: ILookup;
  ProjectIdId?: unknown;
  SeverityId?: ILookup;
  SeverityIdId?: unknown;
  SlaDefinitionId?: ILookup;
  SlaDefinitionIdId?: unknown;
  Priority?: unknown;
  EffectiveFrom?: unknown;
  EffectiveTo?: unknown;
  Created?: unknown;
}
interface ISlaDefinitionRow {
  Id: number;
  SeverityId?: ILookup;
  SeverityIdId?: unknown;
  SlaCode?: unknown;
  OData__UIVersionString?: unknown;
  Status?: unknown;
  EffectiveFrom?: unknown;
  EffectiveTo?: unknown;
  ResponseMinutes?: unknown;
  OnsiteHours?: unknown;
  WorkaroundHours?: unknown;
  ResolutionDays?: unknown;
  OnsiteMinutes?: unknown;
  WorkaroundMinutes?: unknown;
  ResolutionMinutes?: unknown;
  CalendarId?: ILookup;
  CalendarIdId?: unknown;
}
interface IProjectRow {
  Id: number;
  SlaDefinitionId?: ILookup;
  SlaDefinitionIdId?: unknown;
}
interface ISeverityRow { Id?: unknown; SeverityCode?: unknown; Level?: unknown; }
interface ISlaCreatedRow { Id?: unknown; }
interface ITicketSlaRow {
  Id: number;
  TicketId?: ILookup;
  TicketIdId?: unknown;
  SLADefinitionId?: ILookup;
  SLADefinitionIdId?: unknown;
  PolicyRevisionLabel?: unknown;
  ResponseDueAt?: unknown;
  OnsiteDueAt?: unknown;
  WorkaroundDueAt?: unknown;
  ResolutionDueAt?: unknown;
  SlaStatus?: unknown;
  ResponseMinutesActual?: unknown;
  ResolutionMinutesActual?: unknown;
}
interface ISlaEventRow {
  Id?: number;
  EventType?: string;
  IdempotencyKey?: string;
  PreviousValueJson?: string;
  NewValueJson?: string;
  OccurredAt?: string;
}
interface ISlaEventIdentityRow { Id?: number; }
interface ICalendarRow { Id: number; Title?: string; CalendarCode?: unknown; CalendarName?: unknown; TimeZoneId?: unknown; Status?: unknown; }
interface ICalendarDayRow { Id?: number; CalendarId?: ILookup; CalendarIdId?: unknown; Date?: unknown; EndDate?: unknown; DayType?: unknown; }
interface ICalendarPeriodRow { Id?: number; Weekday?: unknown; StartMinuteOfDay?: unknown; EndMinuteOfDay?: unknown; PeriodOrder?: unknown; }
interface ITicketCreatedRow { Id: number; Created?: unknown; }

export interface ITicketSlaConfigurationPreview {
  readonly severityId?: number;
  readonly severityLevel?: string;
  readonly state?: "OnTrack" | "NotConfigured";
  readonly policyCode?: string;
  readonly policyRevisionLabel?: string;
  readonly policyVersion?: number;
  readonly responseMinutes?: number;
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
    const projectId = ticket.projectId;
    const severityId = ticket.severityId;
    if (!projectId || !severityId) {
      throw new Error("SLA start requires ProjectId and SeverityId for an in-scope Ticket.");
    }
    const existing = await this.getTicketSla(ticket.id);
    if (existing) return this.snapshotFromRow(existing.row, existing.definition);

    const prepared = await this.prepareConfiguration({ projectId, severityId, createdAt: ticket.createdAt });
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
    const projectId = ticket.projectId;
    const severityId = ticket.severityId;
    if (!projectId || !severityId) return { state: "NotConfigured" };
    try {
      return (await this.prepareConfiguration({ projectId, severityId, createdAt: ticket.createdAt })).snapshot;
    } catch (error) {
      if (this.isMissingConfiguration(error)) return { state: "NotConfigured" };
      throw error;
    }
  }

  /**
   * Resolves the published Out-of-scope definition by SlaCode. No Project
   * lookup or synthetic Project id is involved in this path.
   */
  public async resolveOutOfScope(input: { slaCode: string; occurredAt?: Date }): Promise<{ severityId: number; severityLevel?: string; snapshot: ITicketSlaSnapshot }> {
    const slaCode = this.requiredText(input.slaCode, "SlaCode");
    const occurredAt = input.occurredAt || new Date();
    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    const escaped = slaCode.replace(/'/g, "''");
    const rows = await this.getAllItems<ISlaDefinitionRow>(definitionList, {
      select: this.definitionSelectFields(),
      expand: ["SeverityId", "CalendarId"],
      filter: `SlaCode eq '${escaped}'`,
      orderBy: [{ field: "EffectiveFrom", ascending: false }],
      top: 20,
    });
    const published = rows.filter((row) => row.Status === "Published").filter((row) => this.isDefinitionEffective(row, occurredAt));
    if (published.length === 0) throw new Error(`Không tìm thấy SLA đã phát hành còn hiệu lực với mã '${slaCode}'.`);
    if (published.length > 1) throw new Error(`Có nhiều SLA '${slaCode}' đang đồng thời hiệu lực; cần cấu hình lại trước khi tạo Ticket.`);
    const definition = published[0];
    this.validateDefinitionMetadata(definition);
    const severityId = this.lookupId(definition.SeverityId, definition.SeverityIdId);
    if (!severityId) throw new Error(`SLA '${slaCode}' chưa cấu hình mức độ nghiêm trọng.`);
    const severityLevel = this.optionalText(definition.SeverityId?.Level);
    const calendarId = this.requiredLookupId(definition.CalendarId, definition.CalendarIdId, "SLADefinition.CalendarId");
    const calendar = await this.getCalendar(calendarId);
    const onsiteMinutes = this.resolveDurationMinutes(definition.OnsiteHours, definition.OnsiteMinutes, 60);
    const workaroundMinutes = this.resolveDurationMinutes(definition.WorkaroundHours, definition.WorkaroundMinutes, 60);
    const resolutionMinutes = this.resolveDurationMinutes(definition.ResolutionDays, definition.ResolutionMinutes, 24 * 60);
    const policyRevisionLabel = this.definitionRevisionLabel(definition);
    return {
      severityId,
      ...(severityLevel ? { severityLevel } : {}),
      snapshot: {
        policyCode: this.requiredText(definition.SlaCode, "SLADefinition.SlaCode"),
        policyRevisionLabel,
        policyVersion: this.compatibilityVersion(policyRevisionLabel),
        state: "OnTrack",
        responseDueAt: addBusinessMinutes(occurredAt, this.requiredNumber(definition.ResponseMinutes, "SLADefinition.ResponseMinutes"), calendar),
        onsiteDueAt: onsiteMinutes !== undefined ? addBusinessMinutes(occurredAt, onsiteMinutes, calendar) : undefined,
        workaroundDueAt: workaroundMinutes !== undefined ? addBusinessMinutes(occurredAt, workaroundMinutes, calendar) : undefined,
        resolutionDueAt: resolutionMinutes !== undefined ? addBusinessMinutes(occurredAt, resolutionMinutes, calendar) : undefined,
      },
    };
  }

  /** Creates the durable TSS_TicketSLA relation for an Out-of-scope Ticket. */
  public async startOutOfScope(ticket: ITicketReadModel, slaCode = "Out of scope"): Promise<ITicketSlaSnapshot> {
    const existing = await this.getTicketSla(ticket.id);
    if (existing) return this.snapshotFromRow(existing.row, existing.definition);
    const persistedSnapshot = ticket.slaSnapshot?.policyCode === slaCode ? ticket.slaSnapshot : undefined;
    const prepared = persistedSnapshot
      ? { snapshot: persistedSnapshot }
      : await this.resolveOutOfScope({ slaCode, occurredAt: ticket.createdAt });
    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    const rows = await this.getAllItems<ISlaDefinitionRow>(definitionList, {
      select: ["Id", "SlaCode", "OData__UIVersionString", "Status", "EffectiveFrom", "EffectiveTo", "CalendarId/Id"],
      expand: ["CalendarId"],
      filter: `SlaCode eq '${slaCode.replace(/'/g, "''")}'`,
      top: 20,
    });
    const effectiveDefinitions = rows.filter((row) => row.Status === "Published" && this.isDefinitionEffective(row, ticket.createdAt));
    const definition = prepared.snapshot.policyRevisionLabel
      ? effectiveDefinitions.find((row) => this.definitionRevisionLabel(row) === prepared.snapshot.policyRevisionLabel)
      : effectiveDefinitions[0];
    if (!definition) throw new Error(`Không tìm thấy SLA '${slaCode}' để tạo quan hệ SLA.`);
    const slaList = this.requiredList(ENV_TSS_TICKET_SLA_LIST_TITLE, "TSS_TICKET_SLA_LIST_TITLE");
    const created = await this.addItem<ISlaCreatedRow>(slaList, {
      TicketIdId: ticket.id,
      SLADefinitionIdId: definition.Id,
      PolicyRevisionLabel: prepared.snapshot.policyRevisionLabel,
      ResponseDueAt: prepared.snapshot.responseDueAt?.toISOString(),
      OnsiteDueAt: prepared.snapshot.onsiteDueAt?.toISOString(),
      WorkaroundDueAt: prepared.snapshot.workaroundDueAt?.toISOString(),
      ResolutionDueAt: prepared.snapshot.resolutionDueAt?.toISOString(),
      SlaStatus: "On Track",
    });
    const slaId = this.requiredNumber(created.Id, "TSS_TicketSLA.Id");
    await this.addEvent(ticket.id, slaId, "START", `${ticket.id}:START`, undefined, {
      policyCode: prepared.snapshot.policyCode,
      policyRevisionLabel: prepared.snapshot.policyRevisionLabel,
      responseDueAt: prepared.snapshot.responseDueAt,
      onsiteDueAt: prepared.snapshot.onsiteDueAt,
      workaroundDueAt: prepared.snapshot.workaroundDueAt,
      resolutionDueAt: prepared.snapshot.resolutionDueAt,
    }, ticket.createdAt);
    return prepared.snapshot;
  }

  /** Starts the Project SLA introduced by an explicit scope correction. */
  public async startCorrected(ticket: ITicketReadModel, projectId: number, severityId: number, occurredAt = new Date()): Promise<ITicketSlaSnapshot> {
    if (!projectId || !severityId) throw new Error("Corrected SLA requires ProjectId and SeverityId.");
    const prepared = await this.prepareConfiguration({ projectId, severityId, createdAt: occurredAt });
    // A correction retry may reach this method after the relation POST has
    // succeeded but before its START event was written.  Reuse the latest
    // relation when it already points to the same Project SLA definition so a
    // retry cannot create a second active relation.
    const existing = await this.getTicketSla(ticket.id);
    if (existing && existing.definition.Id === prepared.resolved.definition.Id) {
      return this.snapshotFromRow(existing.row, existing.definition);
    }
    const slaList = this.requiredList(ENV_TSS_TICKET_SLA_LIST_TITLE, "TSS_TICKET_SLA_LIST_TITLE");
    const created = await this.addItem<ISlaCreatedRow>(slaList, {
      TicketIdId: ticket.id,
      SLADefinitionIdId: prepared.resolved.definition.Id,
      PolicyRevisionLabel: prepared.snapshot.policyRevisionLabel,
      ResponseDueAt: prepared.snapshot.responseDueAt?.toISOString(),
      OnsiteDueAt: prepared.snapshot.onsiteDueAt?.toISOString(),
      WorkaroundDueAt: prepared.snapshot.workaroundDueAt?.toISOString(),
      ResolutionDueAt: prepared.snapshot.resolutionDueAt?.toISOString(),
      SlaStatus: "On Track",
    });
    const slaId = this.requiredNumber(created.Id, "TSS_TicketSLA.Id");
    await this.addEvent(ticket.id, slaId, "START", `${ticket.id}:CORRECTED:${projectId}:${severityId}`, undefined, {
      policyCode: prepared.snapshot.policyCode,
      policyRevisionLabel: prepared.snapshot.policyRevisionLabel,
      responseDueAt: prepared.snapshot.responseDueAt,
      onsiteDueAt: prepared.snapshot.onsiteDueAt,
      workaroundDueAt: prepared.snapshot.workaroundDueAt,
      resolutionDueAt: prepared.snapshot.resolutionDueAt,
    }, occurredAt);
    return prepared.snapshot;
  }

  public async preview(input: { projectId: number; severityId: number; occurredAt?: Date }): Promise<ITicketSlaConfigurationPreview> {
    let prepared: { resolved: IResolvedSlaDefinition; snapshot: ITicketSlaSnapshot };
    try {
      prepared = await this.prepareConfiguration({
        projectId: input.projectId,
        severityId: input.severityId,
        createdAt: input.occurredAt || new Date(),
      });
    } catch (error) {
      if (this.isMissingConfiguration(error)) return { state: "NotConfigured" };
      throw error;
    }
    const definition = prepared.resolved.definition;
    const onsiteMinutes = this.resolveDurationMinutes(definition.OnsiteHours, definition.OnsiteMinutes, 60);
    const workaroundMinutes = this.resolveDurationMinutes(definition.WorkaroundHours, definition.WorkaroundMinutes, 60);
    const resolutionMinutes = this.resolveDurationMinutes(definition.ResolutionDays, definition.ResolutionMinutes, 24 * 60);

    return {
      severityId: this.lookupId(definition.SeverityId, definition.SeverityIdId),
      severityLevel: this.optionalText(definition.SeverityId?.Level),
      policyCode: this.requiredText(definition.SlaCode, "SLADefinition.SlaCode"),
      policyRevisionLabel: this.definitionRevisionLabel(definition),
      policyVersion: this.compatibilityVersion(
        this.definitionRevisionLabel(definition),
      ),
      responseMinutes: this.requiredNumber(definition.ResponseMinutes, "SLADefinition.ResponseMinutes"),
      onsiteMinutes,
      workaroundMinutes,
      resolutionMinutes,
    };
  }

  public async getProjectCoverage(input: { projectId: number; occurredAt?: Date }): Promise<ITicketProjectSlaCoverage> {
    const occurredAt = input.occurredAt || new Date();
    const mappingList = this.requiredList(ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE, "TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE");
    const mappings = await this.getAllItems<ISlaMappingRow>(mappingList, {
      select: ["Id", "ProjectId/Id", "SeverityId/Id", "SlaDefinitionId/Id", "Priority", "EffectiveFrom", "EffectiveTo", "Created"],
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
    const selectedMappings: { severityId: number; mapping: ISlaMappingRow }[] = [];
    let preferredSeverityId: number | undefined;
    let defaultSeverityId: number | undefined;
    candidatesBySeverity.forEach((candidates, severityId) => {
      const choice = this.chooseBestCandidate(candidates, input.projectId, severityId);
      if (choice.error) {
        issues.push({ severityId, code: "PriorityConflict", message: choice.error });
        return;
      }
      if (choice.candidate) {
        selected.set(severityId, choice.candidate.definition);
        selectedMappings.push({ severityId, mapping: choice.candidate.mapping });
      }
    });

    if (selectedMappings.length > 0) {
      selectedMappings.sort((left, right) => {
        const priorityDifference = this.mappingPriority(left.mapping) - this.mappingPriority(right.mapping);
        if (priorityDifference !== 0) return priorityDifference;
        const effectiveDifference = this.mappingEffectiveFrom(right.mapping).getTime() - this.mappingEffectiveFrom(left.mapping).getTime();
        if (effectiveDifference !== 0) return effectiveDifference;
        return right.mapping.Id - left.mapping.Id;
      });
      preferredSeverityId = selectedMappings[0].severityId;
    }

    if (selected.size === 0 && effectiveMappingSeverityIds.size === 0) {
      const defaultDefinition = await this.getProjectDefaultDefinition(input.projectId);
      defaultSeverityId = defaultDefinition
        ? this.lookupId(defaultDefinition.SeverityId, defaultDefinition.SeverityIdId)
        : undefined;
      if (defaultDefinition && defaultSeverityId) {
        selected.set(defaultSeverityId, defaultDefinition);
        preferredSeverityId = defaultSeverityId;
      } else if (defaultDefinition) {
        issues.push({ code: "NoMapping", message: `Default SLA Definition #${defaultDefinition.Id} has no SeverityId.` });
      }
    }

    if (selected.size === 0 && effectiveMappingSeverityIds.size === 0) {
      issues.push({ code: "NoMapping", message: `Project #${input.projectId} has no valid SLA mapping.` });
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
    return {
      projectId: input.projectId,
      ...(preferredSeverityId !== undefined ? { preferredSeverityId } : {}),
      ...(defaultSeverityId !== undefined ? { defaultSeverityId } : {}),
      severities,
      issues,
    };
  }

  public async signalMilestone(ticketId: number, milestone: string, occurredAt: Date, operationKey?: string, _correlationId?: string): Promise<void> {
    const existing = await this.getTicketSla(ticketId);
    if (!existing) throw new Error(`Ticket #${ticketId} has no persisted SLA row.`);
    const events = await this.getEvents(existing.row.Id);
    const alreadyRecorded = events.some((event) => this.eventMilestone(event.NewValueJson) === milestone);
    if (alreadyRecorded) return;
    const patch: Record<string, unknown> = {};
    const calendar = await this.getCalendar(this.requiredLookupId(existing.definition.CalendarId, existing.definition.CalendarIdId, "SLADefinition.CalendarId"));
    const createdAt = await this.getTicketCreatedAt(ticketId);
    if (milestone === "FirstResponse" && existing.row.ResponseMinutesActual == null) {
      patch.ResponseMinutesActual = businessMinutesBetween(createdAt, occurredAt, calendar);
    }
    if ((milestone === "Resolved" || milestone === "Closed") && existing.row.ResolutionMinutesActual == null) {
      patch.ResolutionMinutesActual = businessMinutesBetween(createdAt, occurredAt, calendar);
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
      operationKey || `${ticketId}:${milestone}:${eventState}`,
      existing.row.SlaStatus,
      terminalState ? { milestone, state: terminalState } : { milestone },
      occurredAt,
    );
  }

  public async pause(ticketId: number, reason: string, occurredAt: Date, operationKey?: string, _correlationId?: string): Promise<void> {
    const waitingStatus = reason === "ApprovedHold" ? "ApprovedHold" : reason === "Customer" ? "WaitingCustomer" : undefined;
    if (!waitingStatus) return;
    const existing = await this.getTicketSla(ticketId);
    if (!existing) throw new Error(`Ticket #${ticketId} has no persisted SLA row.`);
    const requestKey = operationKey || `${ticketId}:pause:${occurredAt.toISOString()}`;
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
            ticketStatus: waitingStatus,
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

  public async resume(ticketId: number, occurredAt: Date, operationKey?: string, _correlationId?: string): Promise<void> {
    const existing = await this.getTicketSla(ticketId);
    if (!existing) throw new Error(`Ticket #${ticketId} has no persisted SLA row.`);
    await this.addEvent(ticketId, existing.row.Id, "RESUME", operationKey || `${ticketId}:RESUME:${occurredAt.toISOString()}`, existing.row.SlaStatus, undefined, occurredAt);
  }

  private async prepareConfiguration(input: ISlaResolutionInput): Promise<{
    resolved: IResolvedSlaDefinition;
    snapshot: ITicketSlaSnapshot;
  }> {
    const resolved = await this.resolveDefinition(input);
    const calendar = await this.getCalendar(this.requiredLookupId(resolved.definition.CalendarId, resolved.definition.CalendarIdId, "SLADefinition.CalendarId"));
    const onsiteMinutes = this.resolveDurationMinutes(resolved.definition.OnsiteHours, resolved.definition.OnsiteMinutes, 60);
    const workaroundMinutes = this.resolveDurationMinutes(resolved.definition.WorkaroundHours, resolved.definition.WorkaroundMinutes, 60);
    const resolutionMinutes = this.resolveDurationMinutes(resolved.definition.ResolutionDays, resolved.definition.ResolutionMinutes, 24 * 60);

    return {
      resolved,
      snapshot: {
        policyCode: this.requiredText(resolved.definition.SlaCode, "SLADefinition.SlaCode"),
        policyRevisionLabel: this.definitionRevisionLabel(resolved.definition),
        policyVersion: this.compatibilityVersion(
          this.definitionRevisionLabel(resolved.definition),
        ),
        state: "OnTrack",
        responseDueAt: addBusinessMinutes(input.createdAt, this.requiredNumber(resolved.definition.ResponseMinutes, "SLADefinition.ResponseMinutes"), calendar),
        onsiteDueAt: onsiteMinutes !== undefined ? addBusinessMinutes(input.createdAt, onsiteMinutes, calendar) : undefined,
        workaroundDueAt: workaroundMinutes !== undefined ? addBusinessMinutes(input.createdAt, workaroundMinutes, calendar) : undefined,
        resolutionDueAt: resolutionMinutes !== undefined ? addBusinessMinutes(input.createdAt, resolutionMinutes, calendar) : undefined,
      },
    };
  }

  private resolveDurationMinutes(hoursOrDays: unknown, legacyMinutes: unknown, multiplier: number): number | undefined {
    if (typeof hoursOrDays === "number" && Number.isFinite(hoursOrDays)) {
      return hoursOrDays * multiplier;
    }
    const parsed = Number(hoursOrDays);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed * multiplier;
    }
    if (typeof legacyMinutes === "number" && Number.isFinite(legacyMinutes)) {
      return legacyMinutes;
    }
    const parsedLegacy = Number(legacyMinutes);
    return Number.isFinite(parsedLegacy) && parsedLegacy > 0 ? parsedLegacy : undefined;
  }

  private async resolveDefinition(input: ISlaResolutionInput): Promise<IResolvedSlaDefinition> {
    if (!input.severityId) throw new Error("Ticket has no SeverityId for SLA resolution.");
    const mappingList = this.requiredList(ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE, "TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE");
    const mappings = await this.getAllItems<ISlaMappingRow>(mappingList, {
      select: ["Id", "ProjectId/Id", "SeverityId/Id", "SlaDefinitionId/Id", "Priority", "EffectiveFrom", "EffectiveTo", "Created"],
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
    const published = definitions.filter((item): item is { mapping: ISlaMappingRow; definition: ISlaDefinitionRow } =>
      item.definition?.Status === "Published" && this.isDefinitionEffective(item.definition, input.createdAt));
    if (published.length) {
      const choice = this.chooseBestCandidate(published, input.projectId, input.severityId);
      if (!choice.candidate) throw new Error(choice.error || `No valid SLA mapping is configured for Project #${input.projectId} and Severity #${input.severityId}.`);
      this.validateDefinitionMetadata(choice.candidate.definition);
      return { mapping: choice.candidate.mapping, definition: choice.candidate.definition };
    }
    if (effective.length) {
      throw new Error(`Effective SLA mapping for Project #${input.projectId} and Severity #${input.severityId} does not reference a Published SLA Definition.`);
    }
    const hasExpiredProjectMapping = severityMappings.length > 0 && effective.length === 0;
    const defaultDefinition = severityMappings.length === 0
      ? await this.getProjectDefaultDefinition(input.projectId, input.createdAt)
      : undefined;
    const defaultSeverityId = defaultDefinition
      ? this.lookupId(defaultDefinition.SeverityId, defaultDefinition.SeverityIdId)
      : undefined;
    if (defaultDefinition && defaultSeverityId === input.severityId) {
      return { definition: defaultDefinition };
    }
    if (hasExpiredProjectMapping) {
      const outOfScopeDefinition = await this.getEffectiveOutOfScopeDefinition(input.createdAt);
      if (outOfScopeDefinition) return { definition: outOfScopeDefinition };
    }
    if (severityMappings.length) {
      throw new Error(`No effective SLA mapping exists for Project #${input.projectId} and Severity #${input.severityId} at ${input.createdAt.toISOString()}.`);
    }
    const outOfScopeDefinition = await this.getEffectiveOutOfScopeDefinition(input.createdAt);
    if (outOfScopeDefinition) return { definition: outOfScopeDefinition };
    throw new Error(`No Published SLA Definition maps Project #${input.projectId} and Severity #${input.severityId}; no active Out of scope SLA is configured.`);
  }

  private async getProjectDefaultDefinition(projectId: number, occurredAt?: Date): Promise<ISlaDefinitionRow | undefined> {
    const projectList = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const project = await this.getItemById<IProjectRow>(projectList, projectId, {
      select: ["Id", "SlaDefinitionId/Id"],
      expand: ["SlaDefinitionId"],
    });
    const definitionId = project
      ? this.lookupId(project.SlaDefinitionId, project.SlaDefinitionIdId)
      : undefined;
    if (!definitionId) return undefined;

    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    const definition = await this.getItemById<ISlaDefinitionRow>(definitionList, definitionId, {
      select: this.definitionSelectFields(),
      expand: ["SeverityId", "CalendarId"],
    });
    if (!definition || definition.Status !== "Published" ||
      (occurredAt && !this.isDefinitionEffective(definition, occurredAt))) return undefined;
    this.validateDefinitionMetadata(definition);
    return definition;
  }

  private async getEffectiveOutOfScopeDefinition(occurredAt: Date): Promise<ISlaDefinitionRow | undefined> {
    const definitionList = this.requiredList(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, "TSS_SLA_DEFINITIONS_LIST_TITLE");
    const rows = await this.getAllItems<ISlaDefinitionRow>(definitionList, {
      select: this.definitionSelectFields(),
      expand: ["SeverityId", "CalendarId"],
      filter: "SlaCode eq 'Out of scope'",
      orderBy: [{ field: "EffectiveFrom", ascending: false }],
      top: 20,
    });
    const published = rows.filter((row) => row.Status === "Published" && this.isDefinitionEffective(row, occurredAt));
    if (published.length > 1) {
      throw new Error("Có nhiều SLA 'Out of scope' đang đồng thời hiệu lực; cần cấu hình lại trước khi tạo Ticket.");
    }
    const definition = published[0];
    if (!definition) return undefined;
    this.validateDefinitionMetadata(definition);
    return definition;
  }

  private isMissingConfiguration(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return /No Published SLA(?: Definition)?(?: maps| mapping)/i.test(message) ||
      /No effective SLA mapping exists/i.test(message) ||
      /Effective SLA mapping .* does not reference a Published SLA Definition/i.test(message) ||
      /No valid SLA mapping is configured/i.test(message) ||
      /no (?:valid )?Published Out of scope SLA/i.test(message) ||
      /no active Out of scope SLA/i.test(message);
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
    if (!candidates.length) {
      return { error: `No valid SLA mapping is configured for Project #${projectId} and Severity #${severityId}.` };
    }
    const ranked = [...candidates].sort((left, right) =>
      this.mappingPriority(left.mapping) - this.mappingPriority(right.mapping));
    if (ranked.length > 1 && this.mappingPriority(ranked[0].mapping) === this.mappingPriority(ranked[1].mapping)) {
      return { error: `Multiple Published SLA Definitions have the same highest Priority for Project #${projectId} and Severity #${severityId}.` };
    }
    return { candidate: ranked[0] };
  }

  private mappingPriority(mapping: ISlaMappingRow): number {
    const priority = Number(mapping.Priority);
    return Number.isInteger(priority) && priority > 0 ? priority : Number.MAX_SAFE_INTEGER;
  }

  private async getTicketSla(ticketId: number): Promise<{ row: ITicketSlaRow; definition: ISlaDefinitionRow } | undefined> {
    const slaList = this.requiredList(ENV_TSS_TICKET_SLA_LIST_TITLE, "TSS_TICKET_SLA_LIST_TITLE");
    const items = await this.getAllItems<ITicketSlaRow>(slaList, {
      select: ["Id", "TicketId/Id", "SLADefinitionId/Id", "PolicyRevisionLabel", "ResponseDueAt", "OnsiteDueAt", "WorkaroundDueAt", "ResolutionDueAt", "SlaStatus", "ResponseMinutesActual", "ResolutionMinutesActual"],
      expand: ["TicketId", "SLADefinitionId"],
      filter: `TicketIdId eq ${ticketId}`,
      top: 1,
      orderBy: [{ field: "Id", ascending: false }],
    });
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

  private async addEvent(
    ticketId: number,
    ticketSlaId: number,
    type: "START" | "PAUSE" | "RESUME" | "BREACH" | "MET" | "WARN",
    idempotencyKey: string,
    previousValue: unknown,
    newValue: unknown,
    occurredAt: Date,
  ): Promise<void> {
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
        select: ["Id", "CalendarId/Id", "Date", "EndDate", "DayType"],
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
    const periods = periodRows.map((row) => toWorkingPeriod(row.Weekday, row.StartMinuteOfDay, row.EndMinuteOfDay, calendarId));
    if (!periods.length) throw new Error(`Business Calendar #${calendarId} has no working periods.`);
    assertWorkingPeriodsDoNotOverlap(periods, calendarId);
    const holidays = new Set<string>();
    const specialWorkdays = new Set<string>();
    days.forEach((day) => {
      if (typeof day.Date !== "string") throw new Error(`Business Calendar #${calendarId} has a day without Date.`);
      const date = day.Date.slice(0, 10);
      const endDate = typeof day.EndDate === "string" && day.EndDate.trim()
        ? day.EndDate.slice(0, 10)
        : date;
      const dates = expandBusinessCalendarDateRange(
        date,
        businessCalendarRangeEndDate(date, endDate),
        typeof day.DayType === "string" ? day.DayType : "",
      ).map((entry) => entry.date);
      dates.forEach((value) => {
        if (day.DayType === "Holiday") holidays.add(value);
        if (day.DayType === "SpecialWorkday") specialWorkdays.add(value);
      });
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
      "SeverityId/Level",
      "SlaCode",
      "OData__UIVersionString",
      "Status",
      "EffectiveFrom",
      "EffectiveTo",
      "ResponseMinutes",
      "OnsiteHours",
      "WorkaroundHours",
      "ResolutionDays",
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
      `[TKT_SLA_LEGACY_REVISION] Ticket SLA #${row.Id} has no PolicyRevisionLabel; historical revision is unknown.`,
    );
    return "Legacy/Unknown";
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
      this.periodCalendarLookupFieldPromise = resolveTicketLookupInternalName({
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

  private eventMilestone(newValueJson: unknown): string | undefined {
    if (typeof newValueJson !== "string") return undefined;
    const clean = newValueJson
      .replace(/<[^>]*>/g, "")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .trim();
    try {
      const parsed = JSON.parse(clean);
      return typeof parsed?.milestone === "string" ? parsed.milestone : undefined;
    } catch {
      return undefined;
    }
  }

  private mappingEffectiveFrom(mapping: ISlaMappingRow): Date {
    const date = mapping.EffectiveFrom ? new Date(String(mapping.EffectiveFrom)) : undefined;
    if (!date || Number.isNaN(date.getTime())) throw new Error(`SLA Mapping #${mapping.Id} has invalid EffectiveFrom.`);
    return date;
  }

  private mappingEffectiveTo(mapping: ISlaMappingRow): Date {
    const date = mapping.EffectiveTo ? new Date(String(mapping.EffectiveTo)) : undefined;
    if (!date || Number.isNaN(date.getTime())) return new Date("9999-12-31T23:59:59.999Z");
    return date;
  }

  private isDefinitionEffective(definition: ISlaDefinitionRow, at: Date): boolean {
    const from = definition.EffectiveFrom ? new Date(String(definition.EffectiveFrom)) : undefined;
    const to = definition.EffectiveTo ? new Date(String(definition.EffectiveTo)) : undefined;
    if (from && Number.isNaN(from.getTime())) return false;
    if (to && Number.isNaN(to.getTime())) return false;
    return (!from || from.getTime() <= at.getTime()) && (!to || at.getTime() < to.getTime());
  }

  private lookupId(value: unknown, valueId?: unknown): number | undefined {
    const lookup = value && typeof value === "object" ? value as ILookup : undefined;
    const candidate = lookup?.Id ?? valueId;
    const id = typeof candidate === "number" ? candidate : Number(candidate);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private requiredLookupId(value: unknown, valueId: unknown, field: string): number {
    const id = this.lookupId(value, valueId);
    if (!id) throw new Error(`${field} is missing.`);
    return id;
  }

  private requiredNumber(value: unknown, field: string): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number) || number < 0) throw new Error(`${field} is not a valid number.`);
    return number;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== "string" || !value.trim()) throw new Error(`${field} is missing.`);
    return value.trim();
  }

  private optionalText(value: unknown): string | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;
    return value.trim();
  }
}
