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

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({
    toast: jest.fn(), success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn(),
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
  it("loads only the selected Project assets and defers unrelated catalogs", async () => {
    const listAssetsByProject = jest.fn().mockResolvedValue([{
      id: 77,
      assetCode: "TB-077",
      assetName: "Thiết bị Dự án",
      assetType: "Switch",
      supportProjectId: 10,
      projectCode: "HTKT-N-01",
      vendorName: "Cisco",
      partNumber: "PN-077",
      status: "Operating",
    }]);
    const scopedCatalog: jest.Mocked<ISupportCatalogManagement> = {
      ...catalog,
      listProjects: jest.fn(),
      getProjectOptions: jest.fn().mockResolvedValue([{
        value: "HTKT-N-01",
        label: "HTKT-N-01",
        code: "HTKT-N-01",
        name: "Dự án Miền Bắc",
        customerName: "North",
        id: 10,
      }]),
      listAssets: jest.fn(),
      listAssetsByProject,
      listCategories: jest.fn(),
      getTicketOptions: jest.fn(),
      getEmployeeOptions: jest.fn(),
      getAssetMetrics: jest.fn().mockResolvedValue({
        totalCount: 1,
        operatingCount: 1,
        replacedCount: 0,
        retiredCount: 0,
        supportActiveCount: 1,
        supportExpiredCount: 0,
        supportNotPurchasedCount: 0,
      }),
    };
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/assets?projectId=10"] },
          React.createElement(AssetsPage, { catalog: scopedCatalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(listAssetsByProject).toHaveBeenCalledWith(10);
    expect(scopedCatalog.listAssets).not.toHaveBeenCalled();
    expect(scopedCatalog.getProjectOptions).toHaveBeenCalledTimes(1);
    expect(scopedCatalog.listProjects).not.toHaveBeenCalled();
    expect(scopedCatalog.listCategories).not.toHaveBeenCalled();
    expect(scopedCatalog.getTicketOptions).not.toHaveBeenCalled();
    expect(scopedCatalog.getEmployeeOptions).not.toHaveBeenCalled();
    expect(scopedCatalog.getAssetMetrics).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer!.toJSON())).toContain("TB-077");
    expect(JSON.stringify(renderer!.toJSON())).toContain("/support-projects?projectId=10");
  });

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
    expect(renderer!.root.findAllByProps({ "aria-label": "Import Excel" })).toHaveLength(0);
    expect(JSON.stringify(renderer!.toJSON())).not.toContain("Import Excel");
  });

  it("keeps the page visible and loads only the table page while searching", async () => {
    const asset = {
      id: 1,
      assetCode: "TB-001",
      assetName: "Thiết bị Một",
      serialNumber: "SN-001",
      vendorName: "Cisco",
      partNumber: "PN-001",
      status: "Operating" as const,
    };
    let resolveSearch!: (value: { items: typeof asset[]; nextLink?: string }) => void;
    const pendingSearch = new Promise<{ items: typeof asset[]; nextLink?: string }>((resolve) => {
      resolveSearch = resolve;
    });
    const listAssetsPage = jest.fn()
      .mockResolvedValueOnce({ items: [asset] })
      .mockReturnValueOnce(pendingSearch);
    const searchableCatalog = {
      ...catalog,
      listAssets: jest.fn().mockResolvedValue([asset]),
      listAssetsPage,
      getAssetMetrics: jest.fn().mockResolvedValue({
        totalCount: 1,
        operatingCount: 1,
        replacedCount: 0,
        retiredCount: 0,
        supportActiveCount: 0,
        supportExpiredCount: 0,
        supportNotPurchasedCount: 1,
      }),
    } as jest.Mocked<ISupportCatalogManagement>;
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
          React.createElement(AssetsPage, { catalog: searchableCatalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    const searchInput = renderer!.root.findByProps({
      placeholder: "Mã, tên thiết bị, S/N, P/N, vị trí...",
    });
    act(() => searchInput.props.onChange("TB-002"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
      await Promise.resolve();
    });

    expect(listAssetsPage).toHaveBeenLastCalledWith({
      nextLink: undefined,
      pageSize: 10,
      keyword: "TB-002",
      status: undefined,
    });
    expect(searchableCatalog.listAssets).not.toHaveBeenCalled();
    const loadingView = JSON.stringify(renderer!.toJSON());
    expect(loadingView).toContain("Tổng số thiết bị");
    expect(loadingView).not.toContain("Đang tải danh mục Thiết bị...");

    await act(async () => {
      resolveSearch({ items: [] });
      await pendingSearch;
    });
    renderer!.unmount();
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
