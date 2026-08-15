import * as React from "react";
import { create } from "react-test-renderer";

import { AssetTable } from "@features/supportCatalog/components/AssetManager/AssetTable";
import { CatalogOverflowActions } from "@features/supportCatalog/components/CatalogOverflowActions";

const asset = {
  id: 1,
  assetCode: "TB-01",
  assetName: "Thiết bị 01",
  supportProjectId: 1,
  serialNumber: "SN-01",
  partNumber: "PN-01",
  assetType: "Switch",
  vendorName: "Cisco",
  status: "Operating" as const,
};

const renderActions = (hasManageRole: boolean, canReplaceSerial: boolean): string[] => {
  const renderer = create(
    <AssetTable
      assets={[asset]}
      projectMap={new Map()}
      projectNameMap={new Map()}
      dynamicVendorOptions={[]}
      hasManageRole={hasManageRole}
      canReplaceSerial={canReplaceSerial}
      onEdit={jest.fn()}
      onRma={jest.fn()}
    />,
  );
  return renderer.root
    .findByType(CatalogOverflowActions)
    .props.actions
    .map((action: { key: string }) => action.key);
};

describe("AssetTable permission actions", () => {
  it("does not expose serial replacement to a device manager without serial replace", () => {
    expect(renderActions(true, false)).toEqual(["edit"]);
  });

  it("exposes serial replacement without granting general device management", () => {
    expect(renderActions(false, true)).toEqual(["rma"]);
  });
});
