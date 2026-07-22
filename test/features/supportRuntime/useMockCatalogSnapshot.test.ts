import * as React from "react";
import { act, create } from "react-test-renderer";

import MockSupportCatalog from "@features/supportMock/MockSupportCatalog";
import { useMockCatalogSnapshot } from "@features/supportRuntime/useMockCatalogSnapshot";

const SnapshotProbe: React.FC<{ source: MockSupportCatalog }> = ({ source }) => {
  const snapshot = useMockCatalogSnapshot(source);
  return React.createElement("span", undefined, snapshot.categories.map((category) => category.code).join(","));
};

describe("useMockCatalogSnapshot", () => {
  it("refreshes ticket-facing catalog options after a catalog mutation", async () => {
    const catalog = new MockSupportCatalog(new Map<string, string>(), {
      projects: [],
      assets: [],
      categories: [],
    });
    const renderer = create(React.createElement(SnapshotProbe, { source: catalog }));
    await act(async () => { await Promise.resolve(); });

    await act(async () => {
      await catalog.saveCategory({ code: "NETWORK", name: "Network", isActive: true });
    });

    expect(renderer.root.findByType("span").children).toEqual(["NETWORK"]);
  });
});
