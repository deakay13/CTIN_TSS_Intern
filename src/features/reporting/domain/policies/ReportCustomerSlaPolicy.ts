import type { IReportCustomerProjectMetrics, IReportDimensionCount, IReportSlaTimelineMetrics } from "../models/ReportDetailModels";
import type { ReportSlaStatus, ReportTicketType } from "../models/ReportFacts";

export interface ICustomerProjectTicket {
  readonly ticketId: number;
  readonly customerCode: string;
  readonly projectCode: string;
  readonly ticketType: ReportTicketType;
  readonly severityKey: string;
}

export interface ICustomerProjectSla {
  readonly ticketId: number;
  readonly status: ReportSlaStatus;
  readonly responseTimeMinutes?: number;
  readonly resolutionTimeMinutes?: number;
}

export interface ISlaTimelineEvent {
  readonly id: number;
  readonly ticketId: number;
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly eventType: "WARN" | "BREACH" | "PAUSE" | "RESUME";
}

export interface ISlaEscalation {
  readonly ticketId: number;
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
}

const dimensionCounts = (values: readonly string[]): readonly IReportDimensionCount[] => Array.from(values.reduce((counts, value) => {
  counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}, new Map<string, number>()).entries())
  .map(([key, count]) => ({ key, count }))
  .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key));

const singleActual = (values: readonly (number | undefined)[]): number | undefined => {
  if (values.length !== 1) return undefined;
  const value = values[0];
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
};

export class ReportCustomerSlaPolicy {
  public customerProject(input: { readonly tickets: readonly ICustomerProjectTicket[]; readonly ticketSla: readonly ICustomerProjectSla[] }): readonly IReportCustomerProjectMetrics[] {
    const slaByTicketId = new Map(input.ticketSla.map((sla) => [sla.ticketId, sla]));
    const groups = new Map<string, ICustomerProjectTicket[]>();
    input.tickets.forEach((ticket) => {
      const key = `${ticket.customerCode}\u0000${ticket.projectCode}`;
      const rows = groups.get(key) ?? [];
      rows.push(ticket);
      groups.set(key, rows);
    });
    return Array.from(groups.values()).map((tickets) => {
      const slas = tickets.map((ticket) => slaByTicketId.get(ticket.ticketId));
      return {
        grain: "CustomerProject" as const,
        customerCode: tickets[0].customerCode,
        projectCode: tickets[0].projectCode,
        ticketVolume: tickets.length,
        slaMetCount: slas.filter((sla) => sla?.status === "Met").length,
        slaBreachedCount: slas.filter((sla) => sla?.status === "Breached").length,
        slaNotConfiguredCount: slas.filter((sla) => sla === undefined).length,
        responseTimeMinutes: singleActual(slas.map((sla) => sla?.responseTimeMinutes)),
        resolutionTimeMinutes: singleActual(slas.map((sla) => sla?.resolutionTimeMinutes)),
        topTicketTypes: dimensionCounts(tickets.map((ticket) => ticket.ticketType)),
        topRootCauses: [],
      };
    }).sort((left, right) => `${left.customerCode}\u0000${left.projectCode}`.localeCompare(`${right.customerCode}\u0000${right.projectCode}`));
  }

  public timeline(events: readonly ISlaTimelineEvent[], escalations: readonly ISlaEscalation[]): readonly IReportSlaTimelineMetrics[] {
    const groups = new Map<string, { severityKey: string; slaDefinitionKey: string; ticketIds: Set<number>; warningCount: number; breachCount: number; pauseCount: number; resumeCount: number; escalationCount: number }>();
    const ensure = (severityKey: string, slaDefinitionKey: string) => {
      const key = `${severityKey}\u0000${slaDefinitionKey}`;
      const group = groups.get(key) ?? { severityKey, slaDefinitionKey, ticketIds: new Set<number>(), warningCount: 0, breachCount: 0, pauseCount: 0, resumeCount: 0, escalationCount: 0 };
      groups.set(key, group);
      return group;
    };
    events.forEach((event) => {
      const group = ensure(event.severityKey, event.slaDefinitionKey);
      group.ticketIds.add(event.ticketId);
      if (event.eventType === "WARN") group.warningCount += 1;
      if (event.eventType === "BREACH") group.breachCount += 1;
      if (event.eventType === "PAUSE") group.pauseCount += 1;
      if (event.eventType === "RESUME") group.resumeCount += 1;
    });
    escalations.forEach((escalation) => { const group = ensure(escalation.severityKey, escalation.slaDefinitionKey); group.ticketIds.add(escalation.ticketId); group.escalationCount += 1; });
    return Array.from(groups.values()).map((group) => ({ ...group, ticketCount: group.ticketIds.size })).map(({ ticketIds, ...row }) => row).sort((left, right) => `${left.severityKey}\u0000${left.slaDefinitionKey}`.localeCompare(`${right.severityKey}\u0000${right.slaDefinitionKey}`));
  }
}

export default ReportCustomerSlaPolicy;
