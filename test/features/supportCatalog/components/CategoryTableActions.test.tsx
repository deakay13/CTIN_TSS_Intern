import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";

import { CategoryTable } from "@features/supportCatalog/components/CategoryManager/CategoryTable";
import { CatalogOverflowActions } from "@features/supportCatalog/components/CatalogOverflowActions";

initializeIcons(undefined, { disableWarnings: true });

const activeCustomer = {
  id: 1,
  code: "KH-001",
  name: "Khách hàng Một",
  isActive: true,
};

const renderActionKeys = (
  hasManageRole: boolean,
  canCreateDevices: boolean,
  isActive = true,
  compactLayout = false,
): string[] => {
  const renderer = create(
    <CategoryTable
      categories={[{ ...activeCustomer, isActive }]}
      hasManageRole={hasManageRole}
      canCreateDevices={canCreateDevices}
      isMobile={compactLayout}
      onEdit={jest.fn()}
      onCreateDevice={jest.fn()}
    />,
  );
  const menus = renderer.root.findAllByType(CatalogOverflowActions);
  return menus.length === 0
    ? []
    : menus[0].props.actions.map((action: { key: string }) => action.key);
};

describe("CategoryTable guided actions", () => {
  it("allows a Device creator to resume from an active Customer row", () => {
    expect(renderActionKeys(false, true)).toEqual(["createDevice"]);
  });

  it.each([
    ["tablet", true],
    ["mobile", true],
  ])("keeps the resume action in %s card layout", (_layout, compactLayout) => {
    expect(renderActionKeys(false, true, true, compactLayout)).toEqual(["createDevice"]);
  });

  it("does not offer Device creation for an inactive Customer", () => {
    expect(renderActionKeys(false, true, false)).toEqual([]);
  });

  it("keeps Customer editing separate from Device creation permission", () => {
    expect(renderActionKeys(true, false)).toEqual(["edit"]);
  });
});
