import type { IReportMetricCalculationInput } from "../../../../src/features/reporting/domain/policies/ReportMetricPolicy";
import ReportMetricPopulationPolicy from "../../../../src/features/reporting/domain/policies/ReportMetricPopulationPolicy";
import type { IReportCutoffState } from "../../../../src/features/reporting/domain/policies/ReportStateReconstructor";
import type { ReportSlaStatus, ReportTicketStatus } from "../../../../src/features/reporting/domain/models/ReportFacts";

const cutoffState = (): IReportCutoffState => ({
  ticketStatusByTicketId: new Map([[1, "In Progress"], [2, "Waiting"], [3, "Closed"]]),
  slaStatusByTicketId: new Map([[1, "At Risk"], [2, "On Track"], [3, "Breached"]]),
});

const input: IReportMetricCalculationInput = {
  tickets: [
    { id: 1, ticketCode: "TKT-1", createdAt: "2026-07-02T00:00:00.000Z", currentStatus: "In Progress", customerId: 11, projectId: 21, ticketType: "Incident", severityCode: "Critical" },
    { id: 2, ticketCode: "TKT-2", createdAt: "2026-07-03T00:00:00.000Z", currentStatus: "Waiting", customerId: 11, projectId: 21, ticketType: "Incident", severityCode: "Normal", primaryAssigneeEmail: "owner@ctin.vn" },
    { id: 3, ticketCode: "TKT-3", createdAt: "2026-07-04T00:00:00.000Z", currentStatus: "Closed", customerId: 11, projectId: 21, ticketType: "Incident", severityCode: "Normal", closedAt: "2026-07-10T00:00:00.000Z", primaryAssigneeEmail: "owner@ctin.vn" },
  ],
  statusActivities: [{ id: 3, ticketId: 3, occurredAt: "2026-07-10T00:00:00.000Z", previousStatus: "In Progress", newStatus: "Closed" }],
  slaEvents: [{ id: 3, ticketId: 3, occurredAt: "2026-07-10T00:00:00.000Z", eventType: "BREACH" }],
  cutoffState: cutoffState(),
  fromInclusive: "2026-07-01T00:00:00.000Z",
  toExclusive: "2026-08-01T00:00:00.000Z",
  buildStartedAt: "2026-08-02T00:00:00.000Z",
};

describe("ReportMetricPopulationPolicy", () => {
  it.each([
    ["new", [1, 2, 3]],
    ["open", [1, 2]],
    ["inProgress", [1]],
    ["waiting", [2]],
    ["resolved", []],
    ["closed", [3]],
    ["critical", [1]],
    ["unassigned", [1]],
    ["atRisk", [1]],
    ["breached", [3]],
  ] as const)("selects the hand-derived %s membership", (metric, expectedIds) => {
    expect(new ReportMetricPopulationPolicy().selectTicketIds(metric, input))
      .toEqual(expectedIds);
  });

  it("keeps Resolved in Open subsets, uses Primary Assignee for Unassigned, and ignores missing SLA for At Risk", () => {
    const inputWithResolvedTickets: IReportMetricCalculationInput = {
      ...input,
      tickets: [
        ...input.tickets,
        {
          id: 4,
          ticketCode: "TKT-4",
          createdAt: "2026-07-05T00:00:00.000Z",
          currentStatus: "Resolved",
          customerId: 11,
          projectId: 21,
          assignedTeamId: 31,
          ticketType: "Incident",
          severityCode: "Critical",
        },
        {
          id: 5,
          ticketCode: "TKT-5",
          createdAt: "2026-07-06T00:00:00.000Z",
          currentStatus: "Resolved",
          customerId: 11,
          projectId: 21,
          ticketType: "Incident",
          severityCode: "Normal",
          primaryAssigneeEmail: "owner@ctin.vn",
        },
      ],
      cutoffState: {
        ticketStatusByTicketId: new Map<number, ReportTicketStatus>([
          [1, "In Progress"],
          [2, "Waiting"],
          [3, "Closed"],
          [4, "Resolved"],
          [5, "Resolved"],
        ]),
        slaStatusByTicketId: new Map<number, ReportSlaStatus>([
          [1, "At Risk"],
          [2, "On Track"],
          [3, "Breached"],
          [4, "At Risk"],
        ]),
      },
    };
    const policy = new ReportMetricPopulationPolicy();

    expect(policy.selectTicketIds("open", inputWithResolvedTickets)).toEqual([1, 2, 4, 5]);
    expect(policy.selectTicketIds("critical", inputWithResolvedTickets)).toEqual([1, 4]);
    expect(policy.selectTicketIds("unassigned", inputWithResolvedTickets)).toEqual([1, 4]);
    expect(policy.selectTicketIds("atRisk", inputWithResolvedTickets)).toEqual([1, 4]);
  });
});
