import type { ReportMetricKey } from "../models/ReportDetailModels";
import type { IReportSlaEventFact, IReportStatusActivityFact, IReportTicketFact, ReportTicketStatus } from "../models/ReportFacts";
import type { IReportMetricCalculationInput } from "./ReportMetricPolicy";
import {
  assertReportSlaEventFact,
  assertReportStatusActivityFact,
  assertReportTicketFact,
} from "./ReportStateReconstructor";

const EXCLUDED_STATUSES: readonly ReportTicketStatus[] = ["Cancelled", "Soft Deleted"];
const OPEN_STATUSES: readonly ReportTicketStatus[] = ["New", "Triage", "Assigned", "In Progress", "Waiting", "Pending Approval"];
const METRICS: readonly ReportMetricKey[] = ["new", "open", "inProgress", "waiting", "resolved", "closed", "critical", "unassigned", "atRisk", "breached"];

export class ReportMetricPopulationPolicy {
  public selectTicketIds(metric: ReportMetricKey, input: IReportMetricCalculationInput): readonly number[] {
    this.validate(metric, input);
    const fromInclusive = Date.parse(input.fromInclusive);
    const toExclusive = Date.parse(input.toExclusive);
    const ticketIds = new Set<number>();

    if (metric === "new") {
      input.tickets.forEach((ticket) => {
        if (this.inRange(ticket.createdAt, fromInclusive, toExclusive)) ticketIds.add(ticket.id);
      });
    } else if (metric === "resolved" || metric === "closed") {
      input.tickets.forEach((ticket) => {
        if (metric === "closed" && ticket.closedAt && this.inRange(ticket.closedAt, fromInclusive, toExclusive)) ticketIds.add(ticket.id);
      });
      input.statusActivities.forEach((activity) => {
        if (this.inRange(activity.occurredAt, fromInclusive, toExclusive) && activity.newStatus === (metric === "resolved" ? "Resolved" : "Closed")) ticketIds.add(activity.ticketId);
      });
    } else if (metric === "breached") {
      input.slaEvents.forEach((event) => {
        if (event.eventType === "BREACH" && this.inRange(event.occurredAt, fromInclusive, toExclusive)) ticketIds.add(event.ticketId);
      });
    } else {
      input.tickets.forEach((ticket) => {
        if (Date.parse(ticket.createdAt) >= toExclusive) return;
        const status = input.cutoffState.ticketStatusByTicketId.get(ticket.id);
        if (!status) throw new Error("REPORT_CUTOFF_STATE_MISSING");
        if (EXCLUDED_STATUSES.indexOf(status) !== -1 || OPEN_STATUSES.indexOf(status) === -1) return;
        if (metric === "open") ticketIds.add(ticket.id);
        if (metric === "inProgress" && status === "In Progress") ticketIds.add(ticket.id);
        if (metric === "waiting" && status === "Waiting") ticketIds.add(ticket.id);
        if (metric === "critical" && ticket.severityCode === "Critical") ticketIds.add(ticket.id);
        if (metric === "unassigned" && (!ticket.primaryAssigneeEmail || ticket.primaryAssigneeEmail.trim().length === 0)) ticketIds.add(ticket.id);
        if (metric === "atRisk") {
          const slaStatus = input.cutoffState.slaStatusByTicketId.get(ticket.id);
          if (!slaStatus) throw new Error("REPORT_CUTOFF_STATE_MISSING");
          if (slaStatus === "At Risk") ticketIds.add(ticket.id);
        }
      });
    }

    return Array.from(ticketIds).sort((left, right) => left - right);
  }

  private validate(metric: ReportMetricKey, input: IReportMetricCalculationInput): void {
    if (METRICS.indexOf(metric) === -1 || !input || !Array.isArray(input.tickets) || !Array.isArray(input.statusActivities) || !Array.isArray(input.slaEvents) || !input.cutoffState || typeof input.cutoffState.ticketStatusByTicketId?.get !== "function" || typeof input.cutoffState.slaStatusByTicketId?.get !== "function") {
      throw new Error("REPORT_METRIC_INPUT_INVALID");
    }
    const fromInclusive = this.instant(input.fromInclusive);
    const toExclusive = this.instant(input.toExclusive);
    const buildStartedAt = this.instant(input.buildStartedAt);
    if (fromInclusive >= toExclusive || toExclusive > buildStartedAt) throw new Error("REPORT_METRIC_INPUT_INVALID");
    input.tickets.forEach(assertReportTicketFact);
    input.statusActivities.forEach(assertReportStatusActivityFact);
    input.slaEvents.forEach(assertReportSlaEventFact);
  }

  private inRange(value: string, fromInclusive: number, toExclusive: number): boolean {
    const timestamp = Date.parse(value);
    return timestamp >= fromInclusive && timestamp < toExclusive;
  }

  private instant(value: unknown): number {
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error("REPORT_METRIC_INPUT_INVALID");
    return Date.parse(value);
  }
}

export default ReportMetricPopulationPolicy;
