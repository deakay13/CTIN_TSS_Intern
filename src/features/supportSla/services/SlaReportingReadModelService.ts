import { TICKET_SLA_TARGETS } from "../models/ITicketSla";
import type {
  ISlaExportPlan,
  ISlaKpiSummary,
  ISlaReportDataScope,
  ISlaReportingReadModel,
  ISlaRiskQueueItem,
} from "../models/ISlaReporting";
import type {
  ITicketSlaEvent,
  ITicketSlaSnapshot,
  TicketSlaLifecycleState,
} from "../models/ITicketSlaLifecycle";

const MINUTE_IN_MILLISECONDS = 60 * 1000;
const RISK_STATES: readonly TicketSlaLifecycleState[] = [
  "Warning",
  "AtRisk",
  "Breached",
];

/**
 * Read-only REP boundary. It deliberately consumes immutable Ticket SLA
 * snapshots/events and never resolves the current policy definition.
 */
export default class SlaReportingReadModelService {
  public build(
    snapshots: readonly ITicketSlaSnapshot[],
    events: readonly ITicketSlaEvent[],
    scope: ISlaReportDataScope,
    asOf: Date,
    recentEventLimit = 20,
  ): ISlaReportingReadModel {
    if (!Number.isInteger(recentEventLimit) || recentEventLimit < 0) {
      throw new Error("Recent SLA event limit must be a non-negative integer.");
    }
    const scopedSnapshots = snapshots.filter((snapshot) =>
      this.canReadProject(snapshot.projectId, scope));
    const ticketIds = new Set(scopedSnapshots.map((snapshot) => snapshot.ticketId));
    const recentEvents = events
      .filter((event) =>
        ticketIds.has(event.ticketId) &&
        this.canReadProject(event.projectId, scope))
      .slice()
      .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())
      .slice(0, recentEventLimit)
      .map((event) => ({ ...event, occurredAt: new Date(event.occurredAt) }));

    return {
      generatedAt: new Date(asOf),
      kpis: this.buildKpis(scopedSnapshots),
      riskQueue: scopedSnapshots
        .filter((snapshot) => RISK_STATES.indexOf(snapshot.state) >= 0)
        .map((snapshot) => this.toRiskItem(snapshot, asOf))
        .sort((left, right) =>
          this.remainingSortValue(left) - this.remainingSortValue(right) ||
          this.severityRank(left.severity) - this.severityRank(right.severity) ||
          left.ticketCode.localeCompare(right.ticketCode)),
      recentEvents,
    };
  }

  public planExport(rowCount: number, inlineLimit = 5000): ISlaExportPlan {
    if (!Number.isInteger(rowCount) || rowCount < 0) {
      throw new Error("SLA export row count must be a non-negative integer.");
    }
    if (!Number.isInteger(inlineLimit) || inlineLimit <= 0 || inlineLimit >= 5000) {
      throw new Error("Inline SLA export limit must be an integer in [1, 4999].");
    }
    return {
      rowCount,
      requiresConfirmation: true,
      executionMode: rowCount <= inlineLimit ? "Inline" : "Background",
    };
  }

  private buildKpis(snapshots: readonly ITicketSlaSnapshot[]): ISlaKpiSummary {
    return snapshots.reduce<ISlaKpiSummary>((result, snapshot) => {
      result.total += 1;
      if (snapshot.state === "OnTrack" || snapshot.state === "NotStarted") result.onTrack += 1;
      if (snapshot.state === "Warning") result.warning += 1;
      if (snapshot.state === "AtRisk") result.atRisk += 1;
      if (snapshot.state === "Breached") result.breached += 1;
      if (snapshot.state === "Met") result.met += 1;
      if (snapshot.state === "Paused") result.paused += 1;
      if (snapshot.state === "NotConfigured") result.notConfigured += 1;
      return result;
    }, {
      total: 0,
      onTrack: 0,
      warning: 0,
      atRisk: 0,
      breached: 0,
      met: 0,
      paused: 0,
      notConfigured: 0,
    });
  }

  private toRiskItem(snapshot: ITicketSlaSnapshot, asOf: Date): ISlaRiskQueueItem {
    const clocks = snapshot.projection?.clocks;
    const outstanding = TICKET_SLA_TARGETS
      .map((target) => clocks?.[target])
      .filter((clock): clock is NonNullable<typeof clock> => !!clock)
      .filter((clock) => {
        if (clock.target === "response") return !snapshot.actuals.firstResponseAt;
        if (clock.target === "resolution") return !snapshot.actuals.resolvedAt;
        return true;
      })
      .sort((left, right) => left.dueAt.getTime() - right.dueAt.getTime());
    const nearest = outstanding[0];
    return {
      ticketId: snapshot.ticketId,
      ticketCode: snapshot.ticketCode,
      projectId: snapshot.projectId,
      severity: snapshot.severity,
      state: snapshot.state,
      policyCode: snapshot.projection?.policy.code,
      policyVersion: snapshot.projection?.policy.version,
      nearestDueAt: nearest ? new Date(nearest.dueAt) : undefined,
      remainingMinutes: nearest
        ? Math.max(
          0,
          Math.floor((nearest.dueAt.getTime() - asOf.getTime()) /
            MINUTE_IN_MILLISECONDS),
        )
        : undefined,
    };
  }

  private canReadProject(projectId: number, scope: ISlaReportDataScope): boolean {
    return scope.permittedProjectIds === undefined ||
      scope.permittedProjectIds.indexOf(projectId) >= 0;
  }

  private remainingSortValue(item: ISlaRiskQueueItem): number {
    return item.remainingMinutes === undefined
      ? Number.MAX_SAFE_INTEGER
      : item.remainingMinutes;
  }

  private severityRank(severity: ISlaRiskQueueItem["severity"]): number {
    const order: readonly ISlaRiskQueueItem["severity"][] = [
      "Critical",
      "Major",
      "High",
      "Medium",
      "Low",
    ];
    const rank = order.indexOf(severity);
    return rank < 0 ? order.length : rank;
  }
}
