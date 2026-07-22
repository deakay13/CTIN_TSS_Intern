import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ISupportAccess } from "@features/supportAccess";
import { useOperationsDashboardVM, type IOperationsDashboardDataSource } from "@features/operationsDashboard";

const access: ISupportAccess = {
  email: "ops@ctin.vn",
  displayName: "Operations",
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: ["North", "Central", "South"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const source: IOperationsDashboardDataSource = {
  loadTicketSummaries: async () => [
    { id: 1, region: "North", severity: "Critical", status: "InProgress", slaState: "AtRisk", assigneeEmail: "l1@ctin.vn" },
  ],
};

const DashboardProbe: React.FC = () => {
  const vm = useOperationsDashboardVM({ access, dataSource: source });
  return React.createElement("span", undefined, vm.isLoading ? "loading" : `${vm.metrics?.activeTicketCount || 0}`);
};

describe("useOperationsDashboardVM", () => {
  it("loads scoped ticket summaries and exposes the calculated operational metrics", async () => {
    const renderer = create(React.createElement(DashboardProbe));

    await act(async () => { await Promise.resolve(); });

    expect(renderer.toJSON()).toEqual({ type: "span", props: {}, children: ["1"] });
  });
});
