import type {
  IReportDrilldownRow,
  IReportEscalationRecord,
  IReportSlaDefinitionVersion,
  IReportSlaTimelineEventRecord,
  IReportTicketSlaDetail,
  IReportTicketSlaReference,
  IReportWorklogRecord,
  ReportSlaTimelineEventType,
} from "../domain/models/ReportDetailModels";
import type { ReportScopeResolutionState, ReportSlaStatus, ReportTicketStatus } from "../domain/models/ReportFacts";
import type { ReportSourceValidationReason } from "../domain/models/ReportDataQuality";
import { REPORT_DETAIL_ESCALATION_ACTION_TYPES } from "../config/reportDetailSharePointSchema";
import { mapSharePointTicketStatus } from "./ReportTicketStatusChoiceMapper";
import ReportSourceRowValidationError, {
  isReportSourceRowValidationError,
} from "./ReportSourceRowValidationError";

const SLA_STATUSES: readonly ReportSlaStatus[] = ["Not Started", "On Track", "At Risk", "Breached", "Met"];
const TIMELINE_EVENT_TYPES: readonly ReportSlaTimelineEventType[] = ["WARN", "BREACH", "PAUSE", "RESUME"];
const SCOPE_RESOLUTION_STATES: readonly ReportScopeResolutionState[] = ["Matched", "NeedsReview", "OutOfScope", "Corrected"];

export class ReportDetailSharePointMapper {
  public mapDrilldown(
    row: Record<string, unknown>,
    state?: { readonly status?: ReportTicketStatus; readonly slaStatus?: ReportSlaStatus },
  ): IReportDrilldownRow {
    return this.withRowIdentity(row, this.rawPositiveId(row.Id), () => {
      const scopeResolutionState = row.ScopeResolutionState === undefined || row.ScopeResolutionState === null || row.ScopeResolutionState === ""
        ? undefined
        : this.choice(row.ScopeResolutionState, SCOPE_RESOLUTION_STATES, "TSS_Tickets.ScopeResolutionState");
      const isOutOfScope = scopeResolutionState === "OutOfScope";
      const customer = row.CustomerId === undefined || row.CustomerId === null
        ? undefined
        : this.record(row.CustomerId, "TSS_Tickets.CustomerId");
      const project = row.ProjectId === undefined || row.ProjectId === null
        ? undefined
        : this.record(row.ProjectId, "TSS_Tickets.ProjectId");
      if (!isOutOfScope && !customer) this.fail("TSS_Tickets.CustomerId", "INVALID_LOOKUP");
      if (!isOutOfScope && !project) this.fail("TSS_Tickets.ProjectId", "INVALID_LOOKUP");
      const severity = this.record(row.SeverityId, "TSS_Tickets.SeverityId");
      const severityLevelName = this.optionalText(severity.Level);
      if (customer) this.positiveId(customer.Id, "TSS_Tickets.CustomerId");
      if (project) this.positiveId(project.Id, "TSS_Tickets.ProjectId");
      this.positiveId(severity.Id, "TSS_Tickets.SeverityId");
      const assignee = row.PrimaryAssignee;
      let assigneeEmail: string | undefined;
      if (assignee !== undefined && assignee !== null) {
        const person = this.record(assignee, "TSS_Tickets.PrimaryAssignee");
        this.positiveId(person.Id, "TSS_Tickets.PrimaryAssignee");
        assigneeEmail = this.requiredEmail(person.EMail, "TSS_Tickets.PrimaryAssignee.EMail");
      }
      this.requiredInstant(row.Created, "TSS_Tickets.Created");
      this.optionalInstant(row.ClosedAt, "TSS_Tickets.ClosedAt");
      return {
        ticketId: this.positiveId(row.Id, "TSS_Tickets.Id"),
        ticketCode: this.requiredText(row.TicketCode, "TSS_Tickets.TicketCode"),
        status: state?.status ?? this.ticketStatus(row.Status, "TSS_Tickets.Status"),
        severityCode: this.optionalText(severity.SeverityCode) ?? "UNKNOWN",
        ...(severityLevelName ? { severityLevelName } : {}),
        customerCode: customer
          ? this.requiredText(customer.CustomerCode, "TSS_Tickets.CustomerId.CustomerCode")
          : undefined,
        customerName: customer
          ? this.optionalText(customer.CustomerName) ?? this.optionalText(customer.Title)
          : undefined,
        projectCode: project
          ? this.requiredText(project.ProjectCode, "TSS_Tickets.ProjectId.ProjectCode")
          : undefined,
        projectName: project
          ? this.optionalText(project.ProjectName) ?? this.optionalText(project.Title)
          : undefined,
        serialNumber: this.optionalText(row.SerialNumber),
        scopeResolutionState,
        assigneeEmail,
        slaStatus: state?.slaStatus ?? this.optionalChoice(row.SlaStatus, SLA_STATUSES, "TSS_Tickets.SlaStatus"),
        ticketType: this.optionalText(row.TicketType),
      };
    });
  }

  public mapSlaRiskTicket(row: Record<string, unknown>): IReportDrilldownRow & { readonly severityLevel: number } {
    return this.withRowIdentity(row, this.rawPositiveId(row.Id), () => {
      const severity = this.record(row.SeverityId, "TSS_Tickets.SeverityId");
      return {
        ...this.mapDrilldown(row),
        severityLevel: this.positiveSeverityLevel(severity.Level),
      };
    });
  }

  public mapSlaDetail(row: Record<string, unknown>): IReportTicketSlaDetail {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => ({
      ticketSlaId: this.positiveId(row.Id, "TSS_TicketSLA.Id"),
      ticketId: this.lookupId(row, "TicketId", "TSS_TicketSLA"),
      slaStatus: this.choice(row.SlaStatus, SLA_STATUSES, "TSS_TicketSLA.SlaStatus"),
      responseMinutesActual: this.optionalFiniteNumber(row.ResponseMinutesActual, "TSS_TicketSLA.ResponseMinutesActual"),
      resolutionMinutesActual: this.optionalFiniteNumber(row.ResolutionMinutesActual, "TSS_TicketSLA.ResolutionMinutesActual"),
      responseDueAt: this.optionalInstant(row.ResponseDueAt, "TSS_TicketSLA.ResponseDueAt"),
      resolutionDueAt: this.optionalInstant(row.ResolutionDueAt, "TSS_TicketSLA.ResolutionDueAt"),
    }));
  }

  public mapWorklog(row: Record<string, unknown>): IReportWorklogRecord {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => ({
      ticketId: this.lookupId(row, "TicketId", "TSS_TicketActivities"),
      durationMinutes: this.optionalFiniteNumber(row.DurationMinutes, "TSS_TicketActivities.DurationMinutes"),
    }));
  }

  public mapTicketSlaReference(row: Record<string, unknown>): IReportTicketSlaReference {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => ({
      ticketSlaId: this.positiveId(row.Id, "TSS_TicketSLA.Id"),
      ticketId: this.lookupId(row, "TicketId", "TSS_TicketSLA"),
      slaDefinitionId: this.lookupId(row, "SLADefinitionId", "TSS_TicketSLA"),
      policyRevisionLabel: this.optionalText(row.PolicyRevisionLabel),
      startedAt: this.requiredInstant(row.Created, "TSS_TicketSLA.Created"),
    }));
  }

  public mapSlaDefinitionVersion(row: Record<string, unknown>): IReportSlaDefinitionVersion {
    return this.withRowIdentity(row, undefined, () => ({
      slaDefinitionId: this.positiveId(row.Id, "TSS_SLADefinitions.Id"),
      slaCode: this.requiredText(row.SlaCode, "TSS_SLADefinitions.SlaCode"),
      currentRevisionLabel: this.requiredText(row.OData__UIVersionString, "TSS_SLADefinitions.OData__UIVersionString"),
      severityKey: this.optionalText(this.record(row.SeverityId, "TSS_SLADefinitions.SeverityId").Level) ?? "UNKNOWN",
    }));
  }

  public mapSlaTimelineEvent(row: Record<string, unknown>): IReportSlaTimelineEventRecord {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => ({
      id: this.positiveId(row.Id, "TSS_TicketSLAEvents.Id"),
      ticketId: this.lookupId(row, "TicketId", "TSS_TicketSLAEvents"),
      ticketSlaId: this.lookupId(row, "TicketSLAId", "TSS_TicketSLAEvents"),
      eventType: this.choice(row.EventType, TIMELINE_EVENT_TYPES, "TSS_TicketSLAEvents.EventType"),
      occurredAt: this.requiredInstant(row.OccurredAt, "TSS_TicketSLAEvents.OccurredAt"),
    }));
  }

  public mapEscalation(row: Record<string, unknown>): IReportEscalationRecord {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => {
      this.choice(row.SourceModule, ["SLA"] as const, "TSS_NotificationLogs.SourceModule");
      this.choice(row.Status, ["Sent"] as const, "TSS_NotificationLogs.Status");
      const action = this.requiredText(row.ActionType, "TSS_NotificationLogs.ActionType");
      if (!(REPORT_DETAIL_ESCALATION_ACTION_TYPES as readonly string[]).includes(action)) {
        this.fail("TSS_NotificationLogs.ActionType", "UNSUPPORTED_CHOICE");
      }
      return {
        id: this.positiveId(row.Id, "TSS_NotificationLogs.Id"),
        ticketId: this.lookupId(row, "TicketId", "TSS_NotificationLogs"),
        ticketSlaId: this.lookupId(row, "TicketSLAId", "TSS_NotificationLogs"),
        occurredAt: this.requiredInstant(row.SentAt, "TSS_NotificationLogs.SentAt"),
      };
    });
  }

  private positiveId(value: unknown, field: string): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      const fieldCode = field.slice(field.indexOf(".") + 1);
      this.fail(field, fieldCode === "Id" ? "INVALID_FIELD_TYPE" : "INVALID_LOOKUP");
    }
    return value;
  }

  private requiredText(value: unknown, field: string): string {
    if (value === undefined || value === null || value === "" ||
      (typeof value === "string" && value.trim().length === 0)) {
      this.fail(field, "REQUIRED_FIELD_MISSING");
    }
    if (typeof value !== "string") this.fail(field, "INVALID_FIELD_TYPE");
    return value.trim();
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
  }

  private requiredEmail(value: unknown, field: string): string {
    const email = this.requiredText(value, field);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) this.fail(field, "INVALID_FIELD_TYPE");
    return email;
  }

  private requiredInstant(value: unknown, field: string): string {
    if (value === undefined || value === null || value === "") this.fail(field, "REQUIRED_FIELD_MISSING");
    if (typeof value !== "string") this.fail(field, "INVALID_FIELD_TYPE");
    const parsed = Date.parse(value);
    if (!Number.isFinite(parsed)) this.fail(field, "INVALID_DATE");
    return new Date(parsed).toISOString();
  }

  private optionalInstant(value: unknown, field: string): string | undefined {
    return value === undefined || value === null ? undefined : this.requiredInstant(value, field);
  }

  private choice<T extends string>(value: unknown, choices: readonly T[], field: string): T {
    if (value === undefined || value === null || value === "") this.fail(field, "REQUIRED_FIELD_MISSING");
    if (typeof value !== "string") this.fail(field, "INVALID_FIELD_TYPE");
    if (choices.indexOf(value as T) === -1) this.fail(field, "UNSUPPORTED_CHOICE");
    return value as T;
  }

  private ticketStatus(value: unknown, field: string): ReportTicketStatus {
    const status = mapSharePointTicketStatus(value);
    if (!status) {
      this.fail(
        field,
        value === undefined || value === null || value === ""
          ? "REQUIRED_FIELD_MISSING"
          : typeof value === "string" ? "UNSUPPORTED_CHOICE" : "INVALID_FIELD_TYPE",
      );
    }
    return status;
  }

  private optionalChoice<T extends string>(value: unknown, choices: readonly T[], field: string): T | undefined {
    return value === undefined || value === null ? undefined : this.choice(value, choices, field);
  }

  private optionalFiniteNumber(value: unknown, field: string): number | undefined {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      this.fail(field, "INVALID_FIELD_TYPE");
    }
    return value;
  }

  private positiveSeverityLevel(value: unknown): number {
    if (typeof value === "number" && Number.isInteger(value) && value > 0 && Number.isSafeInteger(value)) {
      return value;
    }
    if (typeof value === "string") {
      const normalized = value.trim();
      if (/^[1-9]\d*$/.test(normalized)) {
        const level = Number(normalized);
        if (Number.isSafeInteger(level)) return level;
      }

      const namedLevels: Record<string, number> = {
        critical: 1,
        high: 2,
        medium: 3,
        normal: 4,
        low: 5,
      };
      const namedLevel = namedLevels[normalized.toLowerCase()];
      if (namedLevel !== undefined) return namedLevel;
    }
    return 99;
  }

  private record(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      this.fail(field, "INVALID_LOOKUP");
    }
    return value as Record<string, unknown>;
  }

  private lookupId(row: Record<string, unknown>, field: string, listCode: string): number {
    const expanded = row[field];
    const value = typeof expanded === "object" && expanded !== null && !Array.isArray(expanded)
      ? (expanded as Record<string, unknown>).Id
      : row[`${field}Id`];
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      this.fail(`${listCode}.${field}`, "INVALID_LOOKUP");
    }
    return value;
  }

  private withRowIdentity<T>(
    row: Record<string, unknown>,
    ticketId: number | undefined,
    map: () => T,
  ): T {
    try {
      return map();
    } catch (error) {
      if (!isReportSourceRowValidationError(error)) throw error;
      throw error.withIdentity(this.rawPositiveId(row.Id), ticketId);
    }
  }

  private rawLookupId(row: Record<string, unknown>, field: string): number | undefined {
    const expanded = row[field];
    return typeof expanded === "object" && expanded !== null && !Array.isArray(expanded)
      ? this.rawPositiveId((expanded as Record<string, unknown>).Id)
      : this.rawPositiveId(row[`${field}Id`]);
  }

  private rawPositiveId(value: unknown): number | undefined {
    return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
  }

  private fail(field: string, reason: ReportSourceValidationReason): never {
    const separator = field.indexOf(".");
    const listCode = separator > 0 ? field.slice(0, separator) : "REP";
    const fieldCode = separator > 0 ? field.slice(separator + 1) : field;
    throw new ReportSourceRowValidationError(listCode, fieldCode, reason);
  }
}

export default ReportDetailSharePointMapper;
