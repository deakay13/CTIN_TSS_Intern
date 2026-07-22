import * as React from "react";
import { act, create } from "react-test-renderer";

import { OperationsDashboardPage } from "@features/operationsDashboard";
import type { ISupportAccess } from "@features/supportAccess";

const access: ISupportAccess = {
  email: "ops@ctin.vn",
  displayName: "Operations",
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: ["North", "Central", "South"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

describe("OperationsDashboardPage", () => {
  it("renders visible KPI cards and workload from its injected datasource", async () => {
    const renderer = create(React.createElement(OperationsDashboardPage, {
      access,
      dataSource: {
        loadTicketSummaries: async () => [
          { id: 1, region: "North" as const, severity: "Critical" as const, status: "InProgress" as const, slaState: "Breached" as const, assigneeEmail: "l1@ctin.vn" },
        ],
      },
    }));

    await act(async () => { await Promise.resolve(); });

    expect(renderer.root.findByProps({ "data-metric": "active" }).findByType("strong").children).toContain("1");
    expect(renderer.root.findByProps({ "data-metric": "breached" }).findByType("strong").children).toContain("1");
    expect(renderer.root.findByProps({ "data-assignee": "l1@ctin.vn" }).children).toContain("1");
  });
});
