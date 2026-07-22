import * as React from "react";
import { act, create } from "react-test-renderer";

import MockSlaPolicyCatalog from "@features/supportMock/MockSlaPolicyCatalog";
import { useMockSlaPolicySnapshot } from "@features/supportRuntime/useMockSlaPolicySnapshot";

const policy = {
  id: 1,
  code: "SLA-N-HIGH-V1",
  supportProjectId: 10,
  severity: "High" as const,
  calendarType: "AlwaysOn" as const,
  responseMinutes: 30,
  resolutionMinutes: 240,
  warningPercent: 50,
  riskPercent: 80,
  version: 1,
  isActive: true,
};

const SnapshotProbe: React.FC<{ source: MockSlaPolicyCatalog }> = ({ source }) => {
  const policies = useMockSlaPolicySnapshot(source);
  return React.createElement("span", undefined, policies.map((item) => item.code).join(","));
};

describe("useMockSlaPolicySnapshot", () => {
  it("refreshes the triage policy options after publishing a new policy version", async () => {
    const catalog = new MockSlaPolicyCatalog(new Map<string, string>(), [policy]);
    const renderer = create(React.createElement(SnapshotProbe, { source: catalog }));
    await act(async () => { await Promise.resolve(); });
    const { id: _id, ...newVersion } = policy;

    await act(async () => {
      await catalog.publish({ ...newVersion, code: "SLA-N-HIGH-V2", version: 2 }, policy.id);
    });

    expect(renderer.root.findByType("span").children).toEqual(["SLA-N-HIGH-V1,SLA-N-HIGH-V2"]);
  });
});
