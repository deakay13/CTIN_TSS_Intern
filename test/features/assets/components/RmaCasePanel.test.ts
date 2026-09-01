/** @jest-environment jsdom */
import * as React from "react";
import { create } from "react-test-renderer";

import { RmaSidePanel } from "@features/assets/components/RmaSidePanel";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import type { IAssetRmaCase } from "@features/assets/models/IAssetRmaCase";

const rmaCase: IAssetRmaCase = {
  id: 1, ticketId: 10, assetId: 1001, originalSerialNumber: "OLD", status: "VendorAuthorized",
  openedAt: new Date("2026-08-01T00:00:00.000Z"),
};

describe("legacy RmaSidePanel", () => {
  it("retains read-only history rendering without a workflow mutation callback", () => {
    const renderer = create(React.createElement(RmaSidePanel, {
      isOpen: true,
      onClose: jest.fn(),
      assetId: 1001,
      assetCode: "TB-1001",
      history: [rmaCase],
    }));
    const panel = renderer.root.findByType(SidePanel);
    expect(panel.props.title).toBe("Lịch sử RMA: TB-1001");
    expect(panel.props.children).toBeDefined();
    expect("onTransition" in panel.props).toBe(false);
  });
});
