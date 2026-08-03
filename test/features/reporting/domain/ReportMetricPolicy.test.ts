import type {
  IReportSlaEventFact,
  IReportStatusActivityFact,
  IReportTicketFact,
  ReportSlaStatus,
  ReportTicketStatus,
} from "../../../../src/features/reporting/domain/models/ReportFacts";
import ReportMetricPolicy from "../../../../src/features/reporting/domain/policies/ReportMetricPolicy";
import type { IReportCutoffState } from "../../../../src/features/reporting/domain/policies/ReportStateReconstructor";

const ticket = (id: number, overrides: Partial<IReportTicketFact> = {}): IReportTicketFact => ({
  id,
  ticketCode: `TKT-${id}`,
  createdAt: "2026-07-05T00:00:00.000Z",
  currentStatus: "In Progress",
  customerId: 11,
  projectId: 21,
  ticketType: "Incident",
  severityCode: "Normal",
  primaryAssigneeEmail: "owner@ctin.vn",
  ...overrides,
});

const activity = (ticketId: number, overrides: Partial<IReportStatusActivityFact> = {}): IReportStatusActivityFact => ({
  id: ticketId,
  ticketId,
  occurredAt: "2026-07-10T00:00:00.000Z",
  previousStatus: "In Progress",
  newStatus: "Resolved",
  ...overrides,
});

const sla = (ticketId: number, overrides: Partial<IReportSlaEventFact> = {}): IReportSlaEventFact => ({
  id: ticketId,
  ticketId,
  occurredAt: "2026-07-05T00:00:00.000Z",
  eventType: "START",
  ...overrides,
});

const cutoffState = (
  ticketStatuses: ReadonlyArray<readonly [number, ReportTicketStatus]>,
  slaStatuses: ReadonlyArray<readonly [number, ReportSlaStatus]>,
): IReportCutoffState => ({
  ticketStatusByTicketId: new Map(ticketStatuses),
  slaStatusByTicketId: new Map(slaStatuses),
});

describe("ReportMetricPolicy", () => {
  it("calculates every KPI from its explicit source definition", () => {
    const policy = new ReportMetricPolicy();
    const result = policy.calculate({
      tickets: [
        ticket(1, { severityCode: "Critical", primaryAssigneeEmail: undefined }),
        ticket(2, { currentStatus: "Waiting" }),
        ticket(3, { currentStatus: "Closed" }),
        ticket(4, { currentStatus: "Cancelled" }),
        ticket(5, { currentStatus: "Soft Deleted" }),
      ],
      statusActivities: [
        activity(1),
        activity(1, { id: 20, newStatus: "Closed" }),
        activity(3, { id: 30, newStatus: "Closed" }),
      ],
      slaEvents: [
        sla(1, { eventType: "WARN" }),
        sla(2),
        sla(3, { eventType: "BREACH" }),
        sla(3, { id: 31, eventType: "BREACH", occurredAt: "2026-07-11T00:00:00.000Z" }),
      ],
      cutoffState: cutoffState(
        [[1, "In Progress"], [2, "Waiting"], [3, "Closed"], [4, "Cancelled"], [5, "Soft Deleted"]],
        [[1, "At Risk"], [2, "On Track"], [3, "Breached"]],
      ),
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: "2026-08-01T00:00:00.000Z",
      buildStartedAt: "2026-08-03T00:00:00.000Z",
    });

    expect(result).toEqual({
      new: 5,
      open: 2,
      inProgress: 1,
      waiting: 1,
      resolved: 1,
      closed: 2,
      critical: 1,
      unassigned: 1,
      atRisk: 1,
      breached: 1,
    });
  });

  it("uses half-open event ranges and reconstructed end snapshots", () => {
    const policy = new ReportMetricPolicy();
    const result = policy.calculate({
      tickets: [ticket(1, { currentStatus: "Closed" })],
      statusActivities: [
        activity(1, { occurredAt: "2026-08-01T00:00:00.000Z", previousStatus: "In Progress", newStatus: "Closed" }),
      ],
      slaEvents: [
        sla(1, { occurredAt: "2026-08-01T00:00:00.000Z", eventType: "BREACH" }),
        sla(1, { id: 2, occurredAt: "2026-07-30T00:00:00.000Z", eventType: "START" }),
      ],
      cutoffState: cutoffState([[1, "In Progress"]], [[1, "On Track"]]),
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: "2026-08-01T00:00:00.000Z",
      buildStartedAt: "2026-08-03T00:00:00.000Z",
    });

    expect(result).toEqual({
      new: 1,
      open: 1,
      inProgress: 1,
      waiting: 0,
      resolved: 0,
      closed: 0,
      critical: 0,
      unassigned: 0,
      atRisk: 0,
      breached: 0,
    });
  });

  it("counts the distinct union of ClosedAt and close events in the period", () => {
    const policy = new ReportMetricPolicy();
    const result = policy.calculate({
      tickets: [
        ticket(1, { closedAt: "2026-07-12T00:00:00.000Z" }),
        ticket(2, { closedAt: "2026-07-13T00:00:00.000Z" }),
        ticket(3, { closedAt: "2026-08-01T00:00:00.000Z" }),
      ],
      statusActivities: [
        activity(1, { newStatus: "Closed" }),
        activity(3, { newStatus: "Closed" }),
      ],
      slaEvents: [],
      cutoffState: cutoffState(
        [[1, "Closed"], [2, "Closed"], [3, "Closed"]],
        [],
      ),
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: "2026-08-01T00:00:00.000Z",
      buildStartedAt: "2026-08-03T00:00:00.000Z",
    });

    expect(result.closed).toBe(3);
  });

  it("includes a ticket cancelled after the cutoff when it was open at the cutoff", () => {
    const policy = new ReportMetricPolicy();
    const result = policy.calculate({
      tickets: [ticket(1, { currentStatus: "Cancelled", severityCode: "Critical", primaryAssigneeEmail: undefined })],
      statusActivities: [
        activity(1, { occurredAt: "2026-08-02T00:00:00.000Z", previousStatus: "In Progress", newStatus: "Cancelled" }),
      ],
      slaEvents: [sla(1, { eventType: "WARN" })],
      cutoffState: cutoffState([[1, "In Progress"]], [[1, "At Risk"]]),
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: "2026-08-01T00:00:00.000Z",
      buildStartedAt: "2026-08-03T00:00:00.000Z",
    });

    expect(result).toMatchObject({ open: 1, inProgress: 1, critical: 1, unassigned: 1, atRisk: 1 });
  });

  it("includes a ticket soft-deleted after the cutoff when it was open at the cutoff", () => {
    const policy = new ReportMetricPolicy();
    const result = policy.calculate({
      tickets: [ticket(1, { currentStatus: "Soft Deleted" })],
      statusActivities: [
        activity(1, { occurredAt: "2026-08-02T00:00:00.000Z", previousStatus: "Waiting", newStatus: "Soft Deleted" }),
      ],
      slaEvents: [sla(1)],
      cutoffState: cutoffState([[1, "Waiting"]], [[1, "On Track"]]),
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: "2026-08-01T00:00:00.000Z",
      buildStartedAt: "2026-08-03T00:00:00.000Z",
    });

    expect(result).toMatchObject({ open: 1, waiting: 1 });
  });

  it("keeps Resolved in current Open KPIs and excludes tickets without SLA from At Risk", () => {
    const policy = new ReportMetricPolicy();
    const result = policy.calculate({
      tickets: [
        ticket(1, {
          currentStatus: "Resolved",
          severityCode: "Critical",
          assignedTeamId: 31,
          primaryAssigneeEmail: undefined,
        }),
        ticket(2, {
          currentStatus: "In Progress",
          primaryAssigneeEmail: "owner@ctin.vn",
        }),
      ],
      statusActivities: [activity(1)],
      slaEvents: [sla(1, { eventType: "WARN" })],
      cutoffState: cutoffState(
        [[1, "Resolved"], [2, "In Progress"]],
        [[1, "At Risk"]],
      ),
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: "2026-08-01T00:00:00.000Z",
      buildStartedAt: "2026-08-03T00:00:00.000Z",
    });

    expect(result).toEqual({
      new: 2,
      open: 2,
      inProgress: 1,
      waiting: 0,
      resolved: 1,
      closed: 0,
      critical: 1,
      unassigned: 1,
      atRisk: 1,
      breached: 0,
    });
  });

  it.each([
    ["a malformed ticket outside the cutoff snapshot", {
      tickets: [ticket(0, { createdAt: "2026-08-02T00:00:00.000Z", ticketCode: " " })] as unknown as IReportTicketFact[],
      statusActivities: [],
      slaEvents: [],
    }],
    ["an unknown status activity without a snapshot ticket", {
      tickets: [],
      statusActivities: [activity(1, { newStatus: "Unknown" as never })],
      slaEvents: [],
    }],
    ["an unknown SLA event without a snapshot ticket", {
      tickets: [],
      statusActivities: [],
      slaEvents: [sla(1, { eventType: "UNKNOWN" as never })],
    }],
  ])("rejects %s before calculating metrics", (_caseName, facts) => {
    const policy = new ReportMetricPolicy();

    expect(() => policy.calculate({
      ...facts,
      cutoffState: cutoffState([], []),
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: "2026-08-01T00:00:00.000Z",
      buildStartedAt: "2026-08-03T00:00:00.000Z",
    })).toThrow("REPORT_STATE_SCHEMA_INVALID");
  });
});
