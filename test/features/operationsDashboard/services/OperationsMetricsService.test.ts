import { OperationsMetricsService } from "@features/operationsDashboard";
import type { ISupportAccess } from "@features/supportAccess";

const northAccess: ISupportAccess = {
  email: "north.lead@ctin.vn",
  displayName: "North Lead",
  isActive: true,
  roles: ["RegionalLead"],
  permittedRegions: ["North"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const operationsAccess: ISupportAccess = {
  ...northAccess,
  roles: ["OperationsManager"],
  permittedRegions: ["North", "Central", "South"],
};

const tickets = [
  { id: 1, region: "North" as const, severity: "Critical" as const, status: "InProgress" as const, slaState: "AtRisk" as const, assigneeEmail: "l1@ctin.vn" },
  { id: 2, region: "North" as const, severity: "Major" as const, status: "Assigned" as const, slaState: "Breached" as const, assigneeEmail: "l1@ctin.vn" },
  { id: 3, region: "Central" as const, severity: "Low" as const, status: "Resolved" as const, slaState: "OnTrack" as const, assigneeEmail: "l2@ctin.vn" },
];

describe("OperationsMetricsService", () => {
  it("limits a regional dashboard to the staff access scope", () => {
    const metrics = new OperationsMetricsService().build(tickets, northAccess);

    expect(metrics.activeTicketCount).toBe(2);
    expect(metrics.atRiskTicketCount).toBe(1);
    expect(metrics.breachedTicketCount).toBe(1);
    expect(metrics.workloadByAssignee).toEqual([{ assigneeEmail: "l1@ctin.vn", ticketCount: 2 }]);
  });

  it("includes all configured regions for an operations manager", () => {
    const metrics = new OperationsMetricsService().build(tickets, operationsAccess);

    expect(metrics.totalTicketCount).toBe(3);
    expect(metrics.criticalTicketCount).toBe(1);
    expect(metrics.majorTicketCount).toBe(1);
  });
});
