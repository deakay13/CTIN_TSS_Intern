import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { SupportProjectsPage } from "@features/supportCatalog/pages/SupportProjectsPage";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

initializeIcons(undefined, { disableWarnings: true });

const mockAccess = { can: () => true, hasAnyAccess: true };

jest.mock("@features/supportCatalog/ui/MdmAccessContext", () => ({
  useMdmAccess: () => ({
    isLoading: false,
    access: mockAccess,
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
  listProjects: jest.fn().mockResolvedValue([]),
  saveProject: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 100 })),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn().mockResolvedValue({}),
  listCategories: jest.fn().mockResolvedValue([]),
  saveCategory: jest.fn().mockResolvedValue({}),
};

describe("SupportProjectsPage", () => {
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
          React.createElement(SupportProjectsPage, { catalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      renderer!.root.findByProps({ "aria-label": "Thêm dự án mới" }),
    ).toBeDefined();
  });

  it("opens a Project form with a locked active Customer from guided state", async () => {
    catalog.listCategories.mockResolvedValueOnce([
      { id: 10, code: "KH-010", name: "Khách hàng Mười", isActive: true },
    ]);
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          {
            initialEntries: [{
              pathname: "/support-projects",
              search: "?customerCode=KH-010",
              state: {
                mdmGuidedCreationIntent: {
                  kind: "createProjectForCustomer",
                  customerCode: "KH-010",
                },
              },
            }],
            future: { v7_startTransition: true, v7_relativeSplatPath: true },
          },
          React.createElement(SupportProjectsPage, { catalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(JSON.stringify(renderer!.toJSON())).toContain("Được chọn từ bước trước");
    expect(JSON.stringify(renderer!.toJSON())).toContain("KH-010 - Khách hàng Mười");
  });

  it("does not open a Project form when the intent and URL Customer differ", async () => {
    catalog.listCategories.mockResolvedValueOnce([
      { id: 10, code: "KH-010", name: "Khách hàng Mười", isActive: true },
    ]);
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          {
            initialEntries: [{
              pathname: "/support-projects",
              search: "?customerCode=KH-OTHER",
              state: {
                mdmGuidedCreationIntent: {
                  kind: "createProjectForCustomer",
                  customerCode: "KH-010",
                },
              },
            }],
          },
          React.createElement(SupportProjectsPage, { catalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderer!.root.findAllByProps({ "data-modal": "true" })).toHaveLength(0);
  });
});
