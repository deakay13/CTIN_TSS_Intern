import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";
import { Link, MemoryRouter } from "react-router-dom";

import { AssetTable } from "@features/supportCatalog/components/AssetManager/AssetTable";
import { CatalogOverflowActions } from "@features/supportCatalog/components/CatalogOverflowActions";

initializeIcons(undefined, { disableWarnings: true });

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

const renderActions = (
  hasManageRole: boolean,
  canReplaceSerial: boolean,
  canCreateProjects = false,
  compactLayout = false,
): string[] => {
  const renderer = create(
    <AssetTable
      assets={[asset]}
      projectMap={new Map()}
      projectNameMap={new Map()}
      dynamicVendorOptions={[]}
      hasManageRole={hasManageRole}
      canReplaceSerial={canReplaceSerial}
      canCreateProjects={canCreateProjects}
      isMobile={compactLayout}
      onEdit={jest.fn()}
      onRma={jest.fn()}
      onRmaHistory={jest.fn()}
      onCreateProject={jest.fn()}
    />,
  );
  return renderer.root
    .findByType(CatalogOverflowActions)
    .props.actions
    .map((action: { key: string }) => action.key);
};

describe("AssetTable permission actions", () => {
  it("does not expose serial replacement to a device manager without serial replace", () => {
    expect(renderActions(true, false)).toEqual(["edit", "rmaHistory"]);
  });

  it("exposes serial replacement without granting general device management", () => {
    expect(renderActions(false, true)).toEqual(["rma", "rmaHistory"]);
  });

  it("exposes project creation without granting device management", () => {
    expect(renderActions(false, false, true)).toEqual(["createProject"]);
  });

  it.each([
    ["tablet", true],
    ["mobile", true],
  ])("keeps project creation in %s card layout", (_layout, compactLayout) => {
    expect(renderActions(false, false, true, compactLayout)).toEqual(["createProject"]);
  });

  it("links a Device code only when its owning Project is resolved", () => {
    const renderer = create(
      <MemoryRouter>
        <AssetTable
          assets={[asset]}
          projectMap={new Map()}
          projectNameMap={new Map()}
          dynamicVendorOptions={[]}
          hasManageRole={false}
          canReplaceSerial={false}
          canCreateProjects={false}
          onEdit={jest.fn()}
          onRma={jest.fn()}
          onRmaHistory={jest.fn()}
          onCreateProject={jest.fn()}
          getProjectHref={() => "/support-projects?projectId=1"}
        />
      </MemoryRouter>,
    );

    const link = renderer.root
      .findAllByType(Link)
      .find(
        (candidate) =>
          candidate.props["aria-label"] === "Xem Dự án của Thiết bị TB-01",
      );
    expect(link?.props.to).toBe("/support-projects?projectId=1");
  });
});
