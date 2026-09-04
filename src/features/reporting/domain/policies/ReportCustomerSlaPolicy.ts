import type { IReportCustomerProjectMetrics, IReportDimensionCount, IReportSlaTimelineEventMetric, IReportSlaTimelineMetrics } from "../models/ReportDetailModels";
import type { ReportSlaStatus, ReportTicketType } from "../models/ReportFacts";
import type { IReportRootCauseResponse } from "../models/ReportRootCause";

export interface ICustomerProjectTicket {
  readonly ticketId: number;
  readonly customerCode?: string;
  readonly customerName?: string;
  readonly projectCode?: string;
  readonly projectName?: string;
  readonly isOutOfScope?: boolean;
  readonly ticketType: ReportTicketType;
  readonly severityKey: string;
}

export interface ICustomerProjectSla {
  readonly ticketId: number;
  readonly status: ReportSlaStatus;
  readonly responseTimeMinutes?: number;
  readonly resolutionTimeMinutes?: number;
}

export interface ISlaTimelineTicketSla {
  readonly ticketSlaId: number;
  readonly ticketId: number;
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly startedAt: string;
  readonly terminalAt?: string;
}

export interface ISlaTimelineEvent {
  readonly id: number;
  readonly ticketSlaId: number;
  readonly occurredAt: string;
  readonly eventType: "WARN" | "BREACH" | "PAUSE" | "RESUME";
}

export interface ISlaEscalation {
  readonly id: number;
  readonly ticketSlaId: number;
  readonly occurredAt: string;
}

export interface ISlaTimelineInput {
  readonly fromInclusiveUtc: string;
  readonly toExclusiveUtc: string;
  readonly cutoverAtUtc?: string;
  readonly ticketSla: readonly ISlaTimelineTicketSla[];
  readonly events: readonly ISlaTimelineEvent[];
  readonly escalations: readonly ISlaEscalation[];
}

const HCM_OFFSET_MS = 7 * 60 * 60 * 1000;

const REPORT_TOP_DIMENSION_LIMIT = 5;

const compareText = (left: string, right: string): number => left === right ? 0 : left < right ? -1 : 1;

const dimensionCounts = (values: readonly string[]): readonly IReportDimensionCount[] => Array.from(values.reduce((counts, value) => {
  counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}, new Map<string, number>()).entries())
  .map(([key, count]) => ({ key, count }))
  .sort((left, right) => right.count - left.count || compareText(left.key, right.key))
  .slice(0, REPORT_TOP_DIMENSION_LIMIT);

const averageActual = (values: readonly (number | undefined)[]): number | undefined => {
  const validValues = values.filter((value): value is number =>
    typeof value === "number" && Number.isFinite(value) && value >= 0,
  );
  if (validValues.length === 0) return undefined;
  const average = validValues.reduce((total, value) => total + value, 0) / validValues.length;
  return Math.round(average * 10) / 10;
};

const latestRootCauseByTicketId = (
  responses: readonly IReportRootCauseResponse[],
): ReadonlyMap<number, IReportRootCauseResponse> => {
  const latest = new Map<number, IReportRootCauseResponse>();
  responses.forEach((response) => {
    const existing = latest.get(response.ticketId);
    if (!existing || response.submittedAt > existing.submittedAt || (
      response.submittedAt === existing.submittedAt && response.responseId > existing.responseId
    )) {
      latest.set(response.ticketId, response);
    }
  });
  return latest;
};

const instant = (value: string): number => {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new Error("REPORT_SLA_TIMELINE_INVALID");
  return parsed;
};

const dayBuckets = (fromInclusiveUtc: string, toExclusiveUtc: string): readonly { readonly day: string; readonly start: number; readonly end: number }[] => {
  const from = instant(fromInclusiveUtc); const to = instant(toExclusiveUtc);
  if (from >= to) throw new Error("REPORT_SLA_TIMELINE_INVALID");
  const local = new Date(from + HCM_OFFSET_MS);
  let start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - HCM_OFFSET_MS;
  const result: Array<{ day: string; start: number; end: number }> = [];
  while (start < to) {
    const date = new Date(start + HCM_OFFSET_MS);
    result.push({ day: date.toISOString().slice(0, 10), start, end: start + 24 * 60 * 60 * 1000 });
    start += 24 * 60 * 60 * 1000;
  }
  return result;
};

const metric = (eventIds: readonly number[], affected: ReadonlySet<number>, denominator: number, availability: "available" | "unavailable"): IReportSlaTimelineEventMetric => ({
  eventCount: availability === "available" ? eventIds.length : 0,
  affectedTicketSlaCount: availability === "available" ? affected.size : 0,
  rate: availability === "available" ? (denominator === 0 ? null : affected.size / denominator) : null,
  availability,
});

export class ReportCustomerSlaPolicy {
  public customerProject(input: {
    readonly tickets: readonly ICustomerProjectTicket[];
    readonly ticketSla: readonly ICustomerProjectSla[];
    readonly rootCauseResponses?: readonly IReportRootCauseResponse[];
  }): readonly IReportCustomerProjectMetrics[] {
    const slaByTicketId = new Map(input.ticketSla.map((sla) => [sla.ticketId, sla]));
    const rootCauseByTicketId = latestRootCauseByTicketId(input.rootCauseResponses ?? []);

    const groups = new Map<string, ICustomerProjectTicket[]>();
    input.tickets.forEach((ticket) => {
      // Keep OOS rows separate from normal Customer/Project rows even when a
      // later correction has not supplied a Project yet.
      const key = `${ticket.isOutOfScope ? "OutOfScope" : "Canonical"}\u0000${ticket.customerCode ?? ""}\u0000${ticket.projectCode ?? ""}`;
      const rows = groups.get(key) ?? [];
      rows.push(ticket);
      groups.set(key, rows);
    });
    return Array.from(groups.values()).map((tickets) => {
      const slas = tickets.map((ticket) => slaByTicketId.get(ticket.ticketId));
      const isOutOfScope = tickets[0].isOutOfScope === true;
      return {
        grain: isOutOfScope ? "Customer" as const : "CustomerProject" as const,
        customerCode: tickets[0].customerCode,
        customerName: tickets[0].customerName,
        projectCode: isOutOfScope ? undefined : tickets[0].projectCode,
        projectName: isOutOfScope ? undefined : tickets[0].projectName,
        isOutOfScope: isOutOfScope || undefined,
        ticketVolume: tickets.length,
        slaMetCount: slas.filter((sla) => sla?.status === "Met").length,
        slaBreachedCount: slas.filter((sla) => sla?.status === "Breached").length,
        slaNotConfiguredCount: slas.filter((sla) => sla === undefined).length,
        responseTimeMinutes: averageActual(slas.map((sla) => sla?.responseTimeMinutes)),
        resolutionTimeMinutes: averageActual(slas.map((sla) => sla?.resolutionTimeMinutes)),
        topTicketTypes: dimensionCounts(tickets.map((ticket) => ticket.ticketType)),
        topRootCauses: dimensionCounts(tickets.map((ticket) => rootCauseByTicketId.get(ticket.ticketId)?.category).filter((category): category is string => category !== undefined)),
      };
    }).sort((left, right) => `${left.isOutOfScope ? "OutOfScope" : "Canonical"}\u0000${left.customerCode ?? ""}\u0000${left.projectCode ?? ""}`.localeCompare(`${right.isOutOfScope ? "OutOfScope" : "Canonical"}\u0000${right.customerCode ?? ""}\u0000${right.projectCode ?? ""}`));
  }

  public timeline(input: ISlaTimelineInput): readonly IReportSlaTimelineMetrics[] {
    const cutover = input.cutoverAtUtc ? instant(input.cutoverAtUtc) : undefined;
    const rows: IReportSlaTimelineMetrics[] = [];
    dayBuckets(input.fromInclusiveUtc, input.toExclusiveUtc).forEach((bucket) => {
      const eligible = input.ticketSla.filter((item) => instant(item.startedAt) < bucket.end && (!item.terminalAt || instant(item.terminalAt) >= bucket.start));
      const byDimensions = new Map<string, ISlaTimelineTicketSla[]>();
      eligible.forEach((item) => { const key = `${item.severityKey}\u0000${item.slaDefinitionKey}`; const group = byDimensions.get(key) ?? []; group.push(item); byDimensions.set(key, group); });
      byDimensions.forEach((ticketSla, key) => {
        const [severityKey, slaDefinitionKey] = key.split("\u0000");
        const ids = new Set(ticketSla.map((item) => item.ticketSlaId));
        const inBucket = <T extends { readonly ticketSlaId: number; readonly occurredAt: string }>(items: readonly T[]) => items.filter((item) => ids.has(item.ticketSlaId) && instant(item.occurredAt) >= bucket.start && instant(item.occurredAt) < bucket.end);
        const events = inBucket(input.events);
        const byType = (eventType: ISlaTimelineEvent["eventType"]) => events.filter((event) => event.eventType === eventType);
        const escalationAvailability = cutover !== undefined && bucket.start >= cutover ? "available" as const : "unavailable" as const;
        const eventMetric = (eventType: ISlaTimelineEvent["eventType"]) => { const values = byType(eventType); return metric(values.map((event) => event.id), new Set(values.map((event) => event.ticketSlaId)), ids.size, "available"); };
        const escalations = inBucket(input.escalations);
        rows.push({ day: bucket.day, bucketStartUtc: new Date(bucket.start).toISOString(), bucketEndUtc: new Date(bucket.end).toISOString(), severityKey, slaDefinitionKey, eligibleTicketSlaCount: ids.size, warning: eventMetric("WARN"), breach: eventMetric("BREACH"), pause: eventMetric("PAUSE"), resume: eventMetric("RESUME"), escalation: metric(escalations.map((event) => event.id), new Set(escalations.map((event) => event.ticketSlaId)), ids.size, escalationAvailability) });
      });
    });
    return rows.sort((left, right) => `${left.day}\u0000${left.severityKey}\u0000${left.slaDefinitionKey}`.localeCompare(`${right.day}\u0000${right.severityKey}\u0000${right.slaDefinitionKey}`));
  }
}

export default ReportCustomerSlaPolicy;
