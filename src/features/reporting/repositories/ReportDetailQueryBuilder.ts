import type { IResolvedReportFilter } from "../domain/models/ReportFilterOptions";
import {
  REPORT_DETAIL_ACTIVITY_FIELDS,
  REPORT_DETAIL_ESCALATION_ACTION_TYPES,
  REPORT_DETAIL_NOTIFICATION_FIELDS,
  REPORT_DETAIL_SLA_DEFINITION_FIELDS,
  REPORT_DETAIL_SLA_EVENT_FIELDS,
  REPORT_DETAIL_SLA_FIELDS,
  REPORT_DETAIL_TICKET_FIELDS,
} from "../config/reportDetailSharePointSchema";
import { mapDomainTicketStatusToSharePoint } from "./ReportTicketStatusChoiceMapper";

export class ReportDetailQueryBuilder {
  public ticket(filter: IResolvedReportFilter, toExclusiveUtc: string): string {
    this.assertUtcInstant(toExclusiveUtc);
    const clauses = [
      `${REPORT_DETAIL_TICKET_FIELDS.created} lt '${toExclusiveUtc}'`,
      this.numericGroup(REPORT_DETAIL_TICKET_FIELDS.customer, filter.customerIds),
      this.numericGroup(REPORT_DETAIL_TICKET_FIELDS.project, filter.projectIds),
      this.numericGroup(REPORT_DETAIL_TICKET_FIELDS.assignedTeam, filter.teamIds),
      this.numericGroup(`${REPORT_DETAIL_TICKET_FIELDS.primaryAssignee}Id`, filter.assigneeIds),
      this.textGroup(REPORT_DETAIL_TICKET_FIELDS.ticketType, filter.ticketTypes),
      this.numericGroup(REPORT_DETAIL_TICKET_FIELDS.severity, filter.severityIds),
      this.ticketStatusGroup(REPORT_DETAIL_TICKET_FIELDS.status, filter.statuses),
    ].filter((clause): clause is string => clause !== undefined);
    return clauses.join(" and ");
  }

  public ticketIds(ids: readonly number[]): string {
    const normalized = this.normalizedIds(ids);
    if (normalized.length === 0) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    return this.group(normalized.map((id) => `${REPORT_DETAIL_TICKET_FIELDS.id} eq ${id}`)) as string;
  }

  public ticketSlaIds(ids: readonly number[]): string {
    const normalized = this.normalizedIds(ids);
    if (normalized.length === 0) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    return this.group(normalized.map((id) => `${REPORT_DETAIL_SLA_FIELDS.ticket}/Id eq ${id}`)) as string;
  }

  public slaDefinitionIds(ids: readonly number[]): string {
    const normalized = this.normalizedIds(ids);
    if (normalized.length === 0) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    return this.group(normalized.map((id) => `${REPORT_DETAIL_SLA_DEFINITION_FIELDS.id} eq ${id}`)) as string;
  }

  public slaTimelineEvents(
    ticketIds: readonly number[],
    fromInclusiveUtc: string,
    toExclusiveUtc: string,
  ): string {
    this.assertUtcRange(fromInclusiveUtc, toExclusiveUtc);
    const tickets = this.numericGroup(
      `${REPORT_DETAIL_SLA_EVENT_FIELDS.ticket}/Id`,
      ticketIds,
    );
    if (!tickets) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    return [
      `${REPORT_DETAIL_SLA_EVENT_FIELDS.occurredAt} ge '${fromInclusiveUtc}'`,
      `${REPORT_DETAIL_SLA_EVENT_FIELDS.occurredAt} lt '${toExclusiveUtc}'`,
      this.textGroup(REPORT_DETAIL_SLA_EVENT_FIELDS.eventType, ["WARN", "BREACH", "PAUSE", "RESUME"]),
      tickets,
    ].join(" and ");
  }

  public worklogs(
    ticketIds: readonly number[],
    fromInclusiveUtc: string,
    toExclusiveUtc: string,
  ): string {
    this.assertUtcRange(fromInclusiveUtc, toExclusiveUtc);
    const tickets = this.numericGroup(
      `${REPORT_DETAIL_ACTIVITY_FIELDS.ticket}/Id`,
      ticketIds,
    );
    if (!tickets) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    return [
      this.textGroup(REPORT_DETAIL_ACTIVITY_FIELDS.activityType, ["Worklog", "WorklogCorrection"]) as string,
      `${REPORT_DETAIL_ACTIVITY_FIELDS.occurredAt} ge '${fromInclusiveUtc}'`,
      `${REPORT_DETAIL_ACTIVITY_FIELDS.occurredAt} lt '${toExclusiveUtc}'`,
      tickets,
    ].join(" and ");
  }

  public slaEscalations(
    ticketIds: readonly number[],
    fromInclusiveUtc: string,
    toExclusiveUtc: string,
  ): string {
    this.assertUtcRange(fromInclusiveUtc, toExclusiveUtc);
    const tickets = this.numericGroup(
      `${REPORT_DETAIL_NOTIFICATION_FIELDS.ticket}/Id`,
      ticketIds,
    );
    if (!tickets) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    return [
      `${REPORT_DETAIL_NOTIFICATION_FIELDS.sourceModule} eq 'SLA'`,
      `${REPORT_DETAIL_NOTIFICATION_FIELDS.status} eq 'Sent'`,
      this.textGroup(REPORT_DETAIL_NOTIFICATION_FIELDS.actionType, [...REPORT_DETAIL_ESCALATION_ACTION_TYPES]),
      `${REPORT_DETAIL_NOTIFICATION_FIELDS.sentAt} ge '${fromInclusiveUtc}'`,
      `${REPORT_DETAIL_NOTIFICATION_FIELDS.sentAt} lt '${toExclusiveUtc}'`,
      tickets,
    ].join(" and ");
  }

  private numericGroup(field: string, values: readonly number[]): string | undefined {
    return this.group(this.normalizedIds(values).map((value) => `${field} eq ${value}`));
  }

  private textGroup(field: string, values: readonly string[]): string | undefined {
    const normalized = Array.from(new Set(values));
    normalized.forEach((value) => {
      if (typeof value !== "string" || value.trim().length === 0) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    });
    normalized.sort();
    return this.group(normalized.map((value) => `${field} eq '${value.replace(/'/g, "''")}'`));
  }

  private ticketStatusGroup(field: string, values: readonly string[]): string | undefined {
    const normalized = values.map((value) => {
      const raw = mapDomainTicketStatusToSharePoint(value);
      if (!raw) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
      return raw;
    });
    return this.textGroup(field, normalized);
  }

  private normalizedIds(values: readonly number[]): number[] {
    const normalized = Array.from(new Set(values));
    normalized.forEach((value) => {
      if (!Number.isInteger(value) || value <= 0) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    });
    return normalized.sort((left, right) => left - right);
  }

  private group(clauses: readonly string[]): string | undefined {
    if (clauses.length === 0) return undefined;
    return clauses.length === 1 ? clauses[0] : `(${clauses.join(" or ")})`;
  }

  private assertUtcInstant(value: unknown): void {
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value)) || new Date(Date.parse(value)).toISOString() !== value) {
      throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    }
  }

  private assertUtcRange(fromInclusiveUtc: unknown, toExclusiveUtc: unknown): void {
    this.assertUtcInstant(fromInclusiveUtc);
    this.assertUtcInstant(toExclusiveUtc);
    if (Date.parse(fromInclusiveUtc as string) >= Date.parse(toExclusiveUtc as string)) {
      throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    }
  }
}

export default ReportDetailQueryBuilder;
