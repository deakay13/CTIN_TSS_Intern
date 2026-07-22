import * as React from "react";
import { act, create } from "react-test-renderer";

import { RmaCasePanel } from "@features/assets/components/RmaCasePanel";
import type { IAssetRmaCase } from "@features/assets/models/IAssetRmaCase";

const rmaCase: IAssetRmaCase = {
  id: 1, ticketId: 10, assetId: 1001, originalSerialNumber: "OLD", status: "VendorAuthorized",
  openedAt: new Date("2026-08-01T00:00:00.000Z"),
};

describe("RmaCasePanel", () => {
  it("requires a replacement serial before recording the receipt transition", async () => {
    const onTransition = jest.fn().mockResolvedValue(undefined);
    const renderer = create(React.createElement(RmaCasePanel, { rmaCase, events: [], onTransition }));
    const button = renderer.root.findByProps({ "aria-label": "Cập nhật RMA #1" });

    expect(button.props.disabled).toBe(true);
    await act(async () => renderer.root.findByProps({ "aria-label": "Serial thay thế" }).props.onChange({ target: { value: "NEW" } }));
    expect(renderer.root.findByProps({ "aria-label": "Cập nhật RMA #1" }).props.disabled).toBeFalsy();
    await act(async () => renderer.root.findByProps({ "aria-label": "Cập nhật RMA #1" }).props.onClick());

    expect(onTransition).toHaveBeenCalledWith(1, "ReplacementReceived", "NEW");
  });
});
