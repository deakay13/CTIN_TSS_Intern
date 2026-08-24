import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { AssetsPage } from "@features/supportCatalog/pages/AssetsPage";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

initializeIcons(undefined, { disableWarnings: true });

jest.mock("@features/supportCatalog/ui/MdmAccessContext", () => ({
  useMdmAccess: () => ({
    isLoading: false,
    access: { can: () => true, hasAnyAccess: true },
    reload: jest.fn(),
  }),
}));

jest.mock("@core/ui/Modal/Modal", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
      isOpen ? React.createElement("div", { "data-modal": "true" }, children) : null,
  };
});

const catalog: jest.Mocked<ISupportCatalogManagement> = {
  listProjects: jest.fn().mockResolvedValue([{ id: 10, code: "HTKT-N-01", customerName: "North", owningRegion: "North", customerServiceStartAt: new Date(), customerServiceEndAt: new Date("2027-01-01"), isActive: true }]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 11 })),
  listCategories: jest.fn().mockResolvedValue([]), saveCategory: jest.fn(),
};

describe("AssetsPage", () => {
  it("exposes the add action for an authorized user", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          {
            future: {
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            },
          },
          React.createElement(AssetsPage, { catalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      renderer!.root.findByProps({ "aria-label": "Thêm thiết bị mới" }),
    ).toBeDefined();
  });

  it("opens a Device form from a guided Customer context", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          {
            initialEntries: [{
              pathname: "/assets",
              state: {
                mdmGuidedCreationIntent: {
                  kind: "createDeviceForCustomer",
                  customerCode: "KH-010",
                },
              },
            }],
            future: { v7_startTransition: true, v7_relativeSplatPath: true },
          },
          React.createElement(AssetsPage, { catalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderer!.root.findAllByProps({ "data-modal": "true" })).toHaveLength(1);
  });

  it("does not open a Device form when the Customer intent is invalid", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          {
            initialEntries: [{
              pathname: "/assets",
              state: {
                mdmGuidedCreationIntent: {
                  kind: "createDeviceForCustomer",
                  customerCode: " ",
                },
              },
            }],
          },
          React.createElement(AssetsPage, { catalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderer!.root.findAllByProps({ "data-modal": "true" })).toHaveLength(0);
  });
});
