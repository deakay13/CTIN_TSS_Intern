import type {
  IReportSlaEventFact,
  IReportStatusActivityFact,
  IReportTicketFact,
  IReportTicketSlaFact,
  ReportScopeResolutionState,
  ReportSlaStatus,
  ReportTicketStatus,
  ReportTicketType,
} from "../models/ReportFacts";

const TICKET_STATUSES: readonly ReportTicketStatus[] = [
  "New", "Triage", "Assigned", "In Progress", "Waiting", "Resolved",
  "Pending Approval", "Closed", "Cancelled", "Soft Deleted",
];
const SLA_EVENT_TYPES = ["START", "WARN", "PAUSE", "RESUME", "BREACH", "MET"];
const TICKET_TYPES: readonly ReportTicketType[] = ["Incident", "Software", "Service Request"];
const UTC_ISO_INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

export interface IReportCutoffStateInput {
  readonly tickets: readonly IReportTicketFact[];
  readonly ticketSla: readonly IReportTicketSlaFact[];
  readonly statusActivities: readonly IReportStatusActivityFact[];
  readonly slaEvents: readonly IReportSlaEventFact[];
  readonly cutoff: string;
  readonly buildStartedAt: string;
}

export interface IReportCutoffState {
  readonly ticketStatusByTicketId: ReadonlyMap<number, ReportTicketStatus>;
  readonly slaStatusByTicketId: ReadonlyMap<number, ReportSlaStatus>;
}

export function assertReportTicketFact(value: unknown): asserts value is IReportTicketFact {
  const isOutOfScope = isRecord(value) && value.scopeResolutionState === "OutOfScope";
  if (!isRecord(value) || !isPositiveInteger(value.id) || !isNonEmptyText(value.ticketCode) ||
    !isSupportedUtcInstant(value.createdAt) || !isTicketStatus(value.currentStatus) ||
    !isReportScopeResolutionState(value.scopeResolutionState) ||
    (isOutOfScope ? false : !isPositiveInteger(value.customerId) || !isPositiveInteger(value.projectId)) ||
    (value.customerId !== undefined && !isPositiveInteger(value.customerId)) ||
    (value.projectId !== undefined && !isPositiveInteger(value.projectId)) ||
    (value.serialNumber !== undefined && !isNonEmptyText(value.serialNumber)) ||
    (value.assignedTeamId !== undefined && !isPositiveInteger(value.assignedTeamId)) ||
    !isTicketType(value.ticketType) || !isNonEmptyText(value.severityCode) ||
    (value.primaryAssigneeId !== undefined && !isPositiveInteger(value.primaryAssigneeId)) ||
    (value.closedAt !== undefined && !isSupportedUtcInstant(value.closedAt)) ||
    (value.primaryAssigneeEmail !== undefined && typeof value.primaryAssigneeEmail !== "string")) {
    throwSchemaInvalid();
  }
}

export function assertReportStatusActivityFact(value: unknown): asserts value is IReportStatusActivityFact {
  if (!isRecord(value) || !isPositiveInteger(value.id) || !isPositiveInteger(value.ticketId) ||
    !isSupportedUtcInstant(value.occurredAt) || !isTicketStatus(value.previousStatus) ||
    !isTicketStatus(value.newStatus)) {
    throwSchemaInvalid();
  }
}

export function assertReportSlaEventFact(value: unknown): asserts value is IReportSlaEventFact {
  if (!isRecord(value) || !isPositiveInteger(value.id) || !isPositiveInteger(value.ticketId) ||
    !isSupportedUtcInstant(value.occurredAt) || SLA_EVENT_TYPES.indexOf(value.eventType as string) === -1) {
    throwSchemaInvalid();
  }
}

export class ReportStateReconstructor {
  public reconstructCutoffState(
    input: IReportCutoffStateInput,
  ): IReportCutoffState {
    const ticketStatusByTicketId = new Map<number, ReportTicketStatus>();
    input.tickets.forEach((ticket) => {
      ticketStatusByTicketId.set(
        ticket.id,
        this.reconstructTicketStatus(
          ticket,
          input.statusActivities,
          input.cutoff,
          input.buildStartedAt,
        ),
      );
    });

    const slaStatusByTicketId = new Map<number, ReportSlaStatus>();
    input.ticketSla.forEach((ticketSla) => {
      slaStatusByTicketId.set(
        ticketSla.ticketId,
        this.reconstructSlaStatus(
          ticketSla.ticketId,
          input.slaEvents,
          input.cutoff,
        ),
      );
    });

    return { ticketStatusByTicketId, slaStatusByTicketId };
  }

  public reconstructTicketStatus(
    ticket: IReportTicketFact,
    activities: readonly IReportStatusActivityFact[],
    cutoff: string,
    buildStartedAt: string,
  ): ReportTicketStatus {
    const cutoffTime = parseReportUtcInstant(cutoff);
    const buildStartedAtTime = parseReportUtcInstant(buildStartedAt);
    if (cutoffTime > buildStartedAtTime) throwSchemaInvalid();
    assertReportTicketFact(ticket);

    let state = ticket.currentStatus;
    const reversals = activities
      .filter((activity) => {
        assertReportStatusActivityFact(activity);
        const occurredAt = parseReportUtcInstant(activity.occurredAt);
        return activity.ticketId === ticket.id && occurredAt >= cutoffTime && occurredAt <= buildStartedAtTime;
      })
      .sort((left, right) => {
        const byOccurredAt = parseReportUtcInstant(right.occurredAt) - parseReportUtcInstant(left.occurredAt);
        return byOccurredAt !== 0 ? byOccurredAt : right.id - left.id;
      });


    reversals.forEach((activity) => {
      if (activity.newStatus !== state) throw new Error("REPORT_STATE_CHAIN_INVALID");
      state = activity.previousStatus;
    });

    return state;
  }

  public reconstructSlaStatus(
    ticketId: number,
    events: readonly IReportSlaEventFact[],
    cutoff: string,
  ): ReportSlaStatus {
    if (!isPositiveInteger(ticketId)) throwSchemaInvalid();
    const cutoffTime = parseReportUtcInstant(cutoff);
    let state: ReportSlaStatus | undefined;
    const historicalEvents = events
      .filter((event) => {
        assertReportSlaEventFact(event);
        return event.ticketId === ticketId && parseReportUtcInstant(event.occurredAt) < cutoffTime;
      })
      .sort((left, right) => {
        const byOccurredAt = parseReportUtcInstant(left.occurredAt) - parseReportUtcInstant(right.occurredAt);
        return byOccurredAt !== 0 ? byOccurredAt : left.id - right.id;
      });

    historicalEvents.forEach((event) => {
      switch (event.eventType) {
        case "START": state = "On Track"; break;
        case "WARN": state = "At Risk"; break;
        case "BREACH": state = "Breached"; break;
        case "MET": state = "Met"; break;
        default: break;
      }
    });

    if (!state) throw new Error("REPORT_SLA_HISTORY_MISSING");
    return state;
  }

}

export function parseReportUtcInstant(value: unknown): number {
  if (!isSupportedUtcInstant(value)) throwSchemaInvalid();
  return Date.parse(value);
}

function isSupportedUtcInstant(value: unknown): value is string {
  if (typeof value !== "string" || !UTC_ISO_INSTANT_PATTERN.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime());
}

function isTicketStatus(value: unknown): value is ReportTicketStatus {
  return TICKET_STATUSES.indexOf(value as ReportTicketStatus) !== -1;
}

function isTicketType(value: unknown): value is ReportTicketType {
  return TICKET_TYPES.indexOf(value as ReportTicketType) !== -1;
}

function isReportScopeResolutionState(value: unknown): value is ReportScopeResolutionState {
  return value === undefined || value === "Matched" || value === "NeedsReview" || value === "OutOfScope" || value === "Corrected";
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function throwSchemaInvalid(): never {
  throw new Error("REPORT_STATE_SCHEMA_INVALID");
}

export default ReportStateReconstructor;
