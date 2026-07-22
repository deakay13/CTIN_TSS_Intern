import MockOperationsDashboardDataSource from "@features/supportMock/MockOperationsDashboardDataSource";
import type { ISupportAccess } from "@features/supportAccess";
import type { ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";

const access: ISupportAccess = {
  email: "ops@ctin.vn",
  displayName: "Operations",
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: ["North", "Central", "South"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const tickets: readonly ITicketQueueItem[] = [{
  id: 1,
  ticketNumber: "TSS-0001",
  source: "Portal",
  status: "Assigned",
  region: "North",
  summary: "Mất kết nối",
  requesterEmail: "requester@ctin.vn",
  severity: "High",
  assigneeEmail: "l1@ctin.vn",
  slaState: "AtRisk",
  slaElapsedPercent: 85,
}];

describe("MockOperationsDashboardDataSource", () => {
  it("adapts scoped ticket queue data into the dashboard summary contract", async () => {
    const source = new MockOperationsDashboardDataSource({ loadQueue: async () => tickets });

    await expect(source.loadTicketSummaries(access)).resolves.toEqual([
      { id: 1, region: "North", severity: "High", status: "Assigned", slaState: "AtRisk", assigneeEmail: "l1@ctin.vn" },
    ]);
  });
});
