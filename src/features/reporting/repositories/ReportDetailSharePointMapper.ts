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
import type { ReportSlaStatus, ReportTicketStatus } from "../domain/models/ReportFacts";
import { mapSharePointTicketStatus } from "./ReportTicketStatusChoiceMapper";

const SLA_STATUSES: readonly ReportSlaStatus[] = ["Not Started", "On Track", "At Risk", "Breached", "Met"];
const TIMELINE_EVENT_TYPES: readonly ReportSlaTimelineEventType[] = ["WARN", "BREACH", "PAUSE", "RESUME"];
const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export class ReportDetailSharePointMapper {
  public mapDrilldown(
    row: Record<string, unknown>,
    state?: { readonly status?: ReportTicketStatus; readonly slaStatus?: ReportSlaStatus },
  ): IReportDrilldownRow {
    const customer = this.record(row.CustomerId);
    const project = this.record(row.ProjectId);
    const severity = this.record(row.SeverityId);
    this.positiveId(customer.Id);
    this.positiveId(project.Id);
    this.positiveId(severity.Id);
    const assignee = row.PrimaryAssignee;
    let assigneeEmail: string | undefined;
    if (assignee !== undefined && assignee !== null) {
      const person = this.record(assignee);
      this.positiveId(person.Id);
      assigneeEmail = this.requiredEmail(person.EMail);
    }
    this.requiredInstant(row.Created);
    this.optionalInstant(row.ClosedAt);
    return {
      ticketId: this.positiveId(row.Id),
      ticketCode: this.requiredText(row.TicketCode),
      status: state?.status ?? this.ticketStatus(row.Status),
      severityCode: this.optionalText(severity.SeverityCode) ?? "UNKNOWN",
      customerCode: this.requiredText(customer.CustomerCode),
      customerName: this.optionalText(customer.CustomerName),
      projectCode: this.requiredText(project.ProjectCode),
      projectName: this.optionalText(project.ProjectName),
      assigneeEmail,
      slaStatus: state?.slaStatus ?? this.optionalChoice(row.SlaStatus, SLA_STATUSES),
      ticketType: this.optionalText(row.TicketType),
    };
  }

  public mapSlaRiskTicket(row: Record<string, unknown>): IReportDrilldownRow & { readonly severityLevel: number } {
    const severity = this.record(row.SeverityId);
    return {
      ...this.mapDrilldown(row),
      severityLevel: this.positiveSeverityLevel(severity.Level),
    };
  }

  public mapSlaDetail(row: Record<string, unknown>): IReportTicketSlaDetail {
    return {
      ticketSlaId: this.positiveId(row.Id),
      ticketId: this.positiveId(this.record(row.TicketId).Id),
      slaStatus: this.choice(row.SlaStatus, SLA_STATUSES),
      responseMinutesActual: this.optionalFiniteNumber(row.ResponseMinutesActual),
      resolutionMinutesActual: this.optionalFiniteNumber(row.ResolutionMinutesActual),
      responseDueAt: this.optionalInstant(row.ResponseDueAt),
      resolutionDueAt: this.optionalInstant(row.ResolutionDueAt),
    };
  }

  public mapWorklog(row: Record<string, unknown>): IReportWorklogRecord {
    const result: {
      ticketId: number;
      durationMinutes?: number;
      id?: number;
      activityType?: "Worklog" | "WorklogCorrection";
      occurredAt?: string;
      correctionOfActivityId?: number;
    } = {
      ticketId: this.positiveId(this.record(row.TicketId).Id),
      durationMinutes: this.optionalWorklogDuration(row.DurationMinutes),
    };
    if (row.Id !== undefined && row.Id !== null) result.id = this.positiveId(row.Id);
    const activityType = this.optionalWorklogActivityType(row.ActivityType);
    if (activityType) result.activityType = activityType;
    const occurredAt = this.optionalInstant(row.OccurredAt);
    if (occurredAt) result.occurredAt = occurredAt;
    const correctionOfActivityId = this.correctionOfActivityId(row.NewValueJson);
    if (correctionOfActivityId !== undefined) result.correctionOfActivityId = correctionOfActivityId;
    return result;
  }

  public mapTicketSlaReference(row: Record<string, unknown>): IReportTicketSlaReference {
    return {
      ticketSlaId: this.positiveId(row.Id),
      ticketId: this.lookupId(row, "TicketId"),
      slaDefinitionId: this.lookupId(row, "SLADefinitionId"),
      policyRevisionLabel: this.optionalText(row.PolicyRevisionLabel),
      startedAt: this.requiredInstant(row.Created),
    };
  }

  public mapSlaDefinitionVersion(row: Record<string, unknown>): IReportSlaDefinitionVersion {
    return {
      slaDefinitionId: this.positiveId(row.Id),
      slaCode: this.requiredText(row.SlaCode),
      currentRevisionLabel: this.requiredText(row.OData__UIVersionString),
      severityKey: this.optionalText(this.record(row.SeverityId).Level)
        ?? this.optionalText(this.record(row.SeverityId).SeverityCode)
        ?? "UNKNOWN",
    };
  }

  public mapSlaTimelineEvent(row: Record<string, unknown>): IReportSlaTimelineEventRecord {
    return {
      id: this.positiveId(row.Id),
      ticketId: this.lookupId(row, "TicketId"),
      ticketSlaId: this.lookupId(row, "TicketSLAId"),
      eventType: this.choice(row.EventType, TIMELINE_EVENT_TYPES),
      occurredAt: this.requiredInstant(row.OccurredAt),
    };
  }

  public mapEscalation(row: Record<string, unknown>): IReportEscalationRecord {
    this.choice(row.SourceModule, ["SLA"] as const);
    this.choice(row.Status, ["Sent"] as const);
    const action = this.requiredText(row.ActionType);
    if (!/^Escalate(?:L1|L2|L3)?$/.test(action)) this.fail();
    return {
      id: this.positiveId(row.Id),
      ticketId: this.lookupId(row, "TicketId"),
      ticketSlaId: this.lookupId(row, "TicketSLAId"),
      occurredAt: this.requiredInstant(row.SentAt),
    };
  }

  private positiveId(value: unknown): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) this.fail();
    return value;
  }

  private requiredText(value: unknown): string {
    const text = this.optionalText(value);
    if (!text) this.fail();
    return text;
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
  }

  private requiredEmail(value: unknown): string {
    const email = this.requiredText(value);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) this.fail();
    return email;
  }

  private requiredInstant(value: unknown): string {
    if (typeof value !== "string" || value.trim().length === 0) this.fail();
    const parsed = Date.parse(value);
    if (!Number.isFinite(parsed)) this.fail();
    return new Date(parsed).toISOString();
  }

  private optionalInstant(value: unknown): string | undefined {
    return value === undefined || value === null ? undefined : this.requiredInstant(value);
  }

  private choice<T extends string>(value: unknown, choices: readonly T[]): T {
    if (typeof value !== "string" || choices.indexOf(value as T) === -1) this.fail();
    return value as T;
  }

  private ticketStatus(value: unknown): ReportTicketStatus {
    const status = mapSharePointTicketStatus(value);
    if (!status) this.fail();
    return status;
  }

  private optionalChoice<T extends string>(value: unknown, choices: readonly T[]): T | undefined {
    return value === undefined || value === null ? undefined : this.choice(value, choices);
  }

  private optionalFiniteNumber(value: unknown): number | undefined {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) this.fail();
    return value;
  }

  private optionalWorklogDuration(value: unknown): number | undefined {
    if (value === undefined || value === null) return undefined;
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }

  private optionalWorklogActivityType(value: unknown): "Worklog" | "WorklogCorrection" | undefined {
    if (value === "Worklog" || value === "WorklogCorrection") return value;
    if (value === undefined || value === null) return undefined;
    this.fail();
  }

  private correctionOfActivityId(value: unknown): number | undefined {
    if (value === undefined || value === null || value === "") return undefined;
    let parsed: unknown = value;
    if (typeof value === "string") {
      try { parsed = JSON.parse(value); } catch { return undefined; }
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return undefined;
    const candidate = (parsed as Record<string, unknown>).correctionOfActivityId;
    if (candidate === undefined || candidate === null) return undefined;
    return this.positiveId(candidate);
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
        "critical": 1,
        "high": 2,
        "medium": 3,
        "normal": 4,
        "low": 5,
      };
      
      const namedLevel = namedLevels[normalized.toLowerCase()];
      if (namedLevel !== undefined) {
        return namedLevel;
      }
    }
    console.warn("[positiveSeverityLevel Fallback] Invalid or missing Level value:", value);
    return 99;
  }

  private record(value: unknown): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) this.fail();
    return value as Record<string, unknown>;
  }

  private lookupId(row: Record<string, unknown>, field: string): number {
    const expanded = row[field];
    if (typeof expanded === "object" && expanded !== null && !Array.isArray(expanded)) {
      return this.positiveId((expanded as Record<string, unknown>).Id);
    }
    return this.positiveId(row[`${field}Id`]);
  }

  private fail(): never {
    throw new Error("REPORT_DETAIL_SOURCE_INVALID");
  }
}

export default ReportDetailSharePointMapper;
