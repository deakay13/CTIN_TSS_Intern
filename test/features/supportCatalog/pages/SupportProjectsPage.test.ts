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

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() }),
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
    expect(renderer!.root.findAllByProps({ "aria-label": "Import Excel" })).toHaveLength(0);
    expect(JSON.stringify(renderer!.toJSON())).not.toContain("Import Excel");
  });

  it("uses the paged project endpoint and defers the customer catalog", async () => {
    const listProjectsPage = jest.fn().mockResolvedValue({
      items: [{
        id: 21,
        code: "PRJ-021",
        projectName: "Dự án phân trang",
        customerName: "Khách hàng Hai Mốt",
        customerCode: "KH-021",
        isActive: true,
      }],
      nextLink: "project-page-2",
    });
    const listCategories = jest.fn();
    const pagedCatalog: jest.Mocked<ISupportCatalogManagement> = {
      ...catalog,
      listProjects: jest.fn(),
      listProjectsPage,
      listCategories,
    };
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(
        React.createElement(MemoryRouter, null, React.createElement(SupportProjectsPage, { catalog: pagedCatalog })),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(listProjectsPage).toHaveBeenCalledWith(
      expect.objectContaining({ nextLink: undefined, pageSize: 10 }),
    );
    expect(pagedCatalog.listProjects).not.toHaveBeenCalled();
    expect(listCategories).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer!.toJSON())).toContain("Dự án phân trang");
  });

  it("uses server paging for a Customer hyperlink without loading all Projects", async () => {
    const listProjectsPage = jest.fn().mockResolvedValue({
      items: [{
        id: 21,
        code: "PRJ-021",
        projectName: "Dự án của khách hàng",
        customerName: "Khách hàng Hai Mốt",
        customerCode: "KH-021",
        isActive: true,
      }],
    });
    const customerContextCatalog: jest.Mocked<ISupportCatalogManagement> = {
      ...catalog,
      listProjects: jest.fn(),
      listProjectsPage,
      getProjectMetrics: jest.fn().mockResolvedValue({ totalCount: 1, activeCount: 1, inactiveCount: 0, expiredCount: 0 }),
      getProjectTotalCount: jest.fn().mockResolvedValue(1),
    };
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/support-projects?customerCode=KH-021"] },
          React.createElement(SupportProjectsPage, { catalog: customerContextCatalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(listProjectsPage).toHaveBeenCalledWith(expect.objectContaining({
      nextLink: undefined,
      pageSize: 10,
      customerCode: "KH-021",
    }));
    expect(customerContextCatalog.listProjects).not.toHaveBeenCalled();
    expect(customerContextCatalog.getProjectMetrics).not.toHaveBeenCalled();
    expect(customerContextCatalog.getProjectTotalCount).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer!.toJSON())).toContain("Dự án PRJ-021");
  });

  it("uses server paging for a Project hyperlink without loading all Projects", async () => {
    const listProjectsPage = jest.fn().mockResolvedValue({
      items: [{
        id: 21,
        code: "PRJ-021",
        projectName: "Dự án Hai Mốt",
        customerName: "Khách hàng Hai Mốt",
        customerCode: "KH-021",
        isActive: true,
      }],
    });
    const projectContextCatalog: jest.Mocked<ISupportCatalogManagement> = {
      ...catalog,
      listProjects: jest.fn(),
      listProjectsPage,
      getProjectMetrics: jest.fn().mockResolvedValue({ totalCount: 1, activeCount: 1, inactiveCount: 0, expiredCount: 0 }),
      getProjectTotalCount: jest.fn().mockResolvedValue(1),
    };
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/support-projects?projectId=21"] },
          React.createElement(SupportProjectsPage, { catalog: projectContextCatalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(listProjectsPage).toHaveBeenCalledWith(expect.objectContaining({
      nextLink: undefined,
      pageSize: 10,
      projectId: 21,
    }));
    expect(projectContextCatalog.listProjects).not.toHaveBeenCalled();
    expect(projectContextCatalog.getProjectMetrics).not.toHaveBeenCalled();
    expect(projectContextCatalog.getProjectTotalCount).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer!.toJSON())).toContain("Dự án PRJ-021");
  });

  it("opens a Project form with a locked active Customer and selected Device from guided state", async () => {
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
                  kind: "createProjectForCustomerAndDevice",
                  customerCode: "KH-010",
                  deviceId: 42,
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
    expect(JSON.stringify(renderer!.toJSON())).toContain("Đã chọn 1 thiết bị");
  });

  it("opens a Project form with the Device locked and Customer selectable when resuming from a Device row", async () => {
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
              state: {
                mdmGuidedCreationIntent: {
                  kind: "createProjectForDevice",
                  deviceId: 42,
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

    const rendered = JSON.stringify(renderer!.toJSON());
    expect(rendered).toContain("Chọn khách hàng...");
    expect(rendered).toContain("Thiết bị đã chọn sẽ luôn thuộc Dự án này");
    expect(rendered).toContain("Đã chọn 1 thiết bị");
    expect(rendered).not.toContain("Được chọn từ bước trước");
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
                  kind: "createProjectForCustomerAndDevice",
                  customerCode: "KH-010",
                  deviceId: 42,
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
