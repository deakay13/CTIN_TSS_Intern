import { canAccessSupportRegion, type ISupportAccess } from "@features/supportAccess";
import type { TicketStatus } from "@features/supportCore";

import type {
  IAssigneeWorkload,
  IOperationsMetrics,
  IOperationsTicketSummary,
} from "../models/IOperationsDashboard";

const INACTIVE_TICKET_STATUSES: readonly TicketStatus[] = [
  "Resolved",
  "Closed",
  "Cancelled",
];

export default class OperationsMetricsService {
  public build(
    tickets: readonly IOperationsTicketSummary[],
    access: ISupportAccess,
  ): IOperationsMetrics {
    const scopedTickets = tickets.filter((ticket) =>
      canAccessSupportRegion(access, ticket.region),
    );
    const activeTickets = scopedTickets.filter(
      (ticket) => INACTIVE_TICKET_STATUSES.indexOf(ticket.status) < 0,
    );

    return {
      totalTicketCount: scopedTickets.length,
      activeTicketCount: activeTickets.length,
      atRiskTicketCount: activeTickets.filter((ticket) => ticket.slaState === "AtRisk").length,
      breachedTicketCount: activeTickets.filter((ticket) => ticket.slaState === "Breached").length,
      criticalTicketCount: activeTickets.filter((ticket) => ticket.severity === "Critical").length,
      majorTicketCount: activeTickets.filter((ticket) => ticket.severity === "Major").length,
      workloadByAssignee: this.buildWorkload(activeTickets),
    };
  }

  private buildWorkload(
    tickets: readonly IOperationsTicketSummary[],
  ): IAssigneeWorkload[] {
    const counts = tickets.reduce<Record<string, number>>((result, ticket) => {
      if (ticket.assigneeEmail) {
        result[ticket.assigneeEmail] = (result[ticket.assigneeEmail] || 0) + 1;
      }
      return result;
    }, {});

    return Object.keys(counts)
      .map((assigneeEmail) => ({ assigneeEmail, ticketCount: counts[assigneeEmail] }))
      .sort((left, right) => right.ticketCount - left.ticketCount || left.assigneeEmail.localeCompare(right.assigneeEmail));
  }
}
