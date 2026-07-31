import type { IReportMetrics } from "../models/ReportMetrics";
import type {
  IReportSlaEventFact,
  IReportStatusActivityFact,
  IReportTicketFact,
  ReportTicketStatus,
} from "../models/ReportFacts";
import type { IReportCutoffState } from "./ReportStateReconstructor";
import {
  assertReportSlaEventFact,
  assertReportStatusActivityFact,
  assertReportTicketFact,
} from "./ReportStateReconstructor";

export interface IReportMetricCalculationInput {
  readonly tickets: readonly IReportTicketFact[];
  readonly statusActivities: readonly IReportStatusActivityFact[];
  readonly slaEvents: readonly IReportSlaEventFact[];
  readonly cutoffState: IReportCutoffState;
  readonly fromInclusive: string;
  readonly toExclusive: string;
  readonly buildStartedAt: string;
}

const EXCLUDED_STATUSES: readonly ReportTicketStatus[] = ["Cancelled", "Soft Deleted"];
const OPEN_STATUSES: readonly ReportTicketStatus[] = [
  "New", "Triage", "Assigned", "In Progress", "Waiting", "Pending Approval",
];

export class ReportMetricPolicy {
  public calculate(input: IReportMetricCalculationInput): IReportMetrics {
    if (!input || !Array.isArray(input.tickets) || !Array.isArray(input.statusActivities) ||
      !Array.isArray(input.slaEvents) || !input.cutoffState ||
      typeof input.cutoffState.ticketStatusByTicketId?.get !== "function" ||
      typeof input.cutoffState.slaStatusByTicketId?.get !== "function") {
      throw new Error("REPORT_METRIC_INPUT_INVALID");
    }
    const fromInclusive = this.parseInstant(input.fromInclusive);
    const toExclusive = this.parseInstant(input.toExclusive);
    const buildStartedAt = this.parseInstant(input.buildStartedAt);
    if (fromInclusive >= toExclusive || toExclusive > buildStartedAt) {
      throw new Error("REPORT_METRIC_INPUT_INVALID");
    }
    input.tickets.forEach(assertReportTicketFact);
    input.statusActivities.forEach(assertReportStatusActivityFact);
    input.slaEvents.forEach(assertReportSlaEventFact);

    const newTicketIds = new Set<number>();
    input.tickets.forEach((ticket) => {
      const createdAt = this.parseInstant(ticket.createdAt);
      if (createdAt >= fromInclusive && createdAt < toExclusive) newTicketIds.add(ticket.id);
    });

    const resolvedTicketIds = new Set<number>();
    const closedTicketIds = new Set<number>();
    input.tickets.forEach((ticket) => {
      if (!ticket.closedAt) return;
      const closedAt = this.parseInstant(ticket.closedAt);
      if (closedAt >= fromInclusive && closedAt < toExclusive) {
        closedTicketIds.add(ticket.id);
      }
    });
    input.statusActivities.forEach((activity) => {
      const occurredAt = this.parseInstant(activity.occurredAt);
      if (occurredAt >= fromInclusive && occurredAt < toExclusive) {
        if (activity.newStatus === "Resolved") resolvedTicketIds.add(activity.ticketId);
        if (activity.newStatus === "Closed") closedTicketIds.add(activity.ticketId);
      }
    });

    const breachedTicketIds = new Set<number>();
    input.slaEvents.forEach((event) => {
      const occurredAt = this.parseInstant(event.occurredAt);
      if (event.eventType === "BREACH" && occurredAt >= fromInclusive && occurredAt < toExclusive) {
        breachedTicketIds.add(event.ticketId);
      }
    });

    const openTicketIds = new Set<number>();
    const inProgressTicketIds = new Set<number>();
    const waitingTicketIds = new Set<number>();
    const criticalTicketIds = new Set<number>();
    const unassignedTicketIds = new Set<number>();
    const atRiskTicketIds = new Set<number>();

    input.tickets.forEach((ticket) => {
      const createdAt = this.parseInstant(ticket.createdAt);
      if (createdAt >= toExclusive) return;

      const status = input.cutoffState.ticketStatusByTicketId.get(ticket.id);
      if (!status) throw new Error("REPORT_CUTOFF_STATE_MISSING");
      if (EXCLUDED_STATUSES.indexOf(status) !== -1 || OPEN_STATUSES.indexOf(status) === -1) return;

      openTicketIds.add(ticket.id);
      if (status === "In Progress") inProgressTicketIds.add(ticket.id);
      if (status === "Waiting") waitingTicketIds.add(ticket.id);
      if (ticket.severityCode === "Critical") criticalTicketIds.add(ticket.id);
      if (!ticket.primaryAssigneeEmail || ticket.primaryAssigneeEmail.trim().length === 0) {
        unassignedTicketIds.add(ticket.id);
      }
      const slaStatus = input.cutoffState.slaStatusByTicketId.get(ticket.id);
      if (!slaStatus) throw new Error("REPORT_CUTOFF_STATE_MISSING");
      if (slaStatus === "At Risk") {
        atRiskTicketIds.add(ticket.id);
      }
    });

    return {
      new: newTicketIds.size,
      open: openTicketIds.size,
      inProgress: inProgressTicketIds.size,
      waiting: waitingTicketIds.size,
      resolved: resolvedTicketIds.size,
      closed: closedTicketIds.size,
      critical: criticalTicketIds.size,
      unassigned: unassignedTicketIds.size,
      atRisk: atRiskTicketIds.size,
      breached: breachedTicketIds.size,
    };
  }

  private parseInstant(value: unknown): number {
    if (typeof value !== "string") throw new Error("REPORT_METRIC_INPUT_INVALID");
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) throw new Error("REPORT_METRIC_INPUT_INVALID");
    return timestamp;
  }
}

export default ReportMetricPolicy;
