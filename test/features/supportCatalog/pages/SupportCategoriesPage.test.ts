import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { SupportCategoriesPage } from "@features/supportCatalog/pages/SupportCategoriesPage";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

initializeIcons(undefined, { disableWarnings: true });

jest.mock("@core/hooks", () => ({
  ...jest.requireActual("@core/hooks"),
  useIsMobile: () => false,
}));

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() }),
}));

const mockAllowedActions = new Set<string>();
const mockAccess = {
  can: (actionCode: string) => mockAllowedActions.has(actionCode),
  hasAnyAccess: true,
};

jest.mock("@features/supportCatalog/ui/MdmAccessContext", () => ({
  useMdmAccess: () => ({
    isLoading: false,
    access: mockAccess,
    reload: jest.fn(),
  }),
}));

const catalog: jest.Mocked<ISupportCatalogManagement> = {
  listProjects: jest.fn(), saveProject: jest.fn(),
  listAssets: jest.fn(), saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue([{ id: 1, code: "NETWORK", name: "Hạ tầng mạng", isActive: true }]),
  saveCategory: jest.fn().mockResolvedValue({ id: 2, code: "SECURITY", name: "An toàn thông tin", isActive: true }),
};

describe("SupportCategoriesPage", () => {
  beforeEach(() => {
    mockAllowedActions.clear();
    jest.clearAllMocks();
    catalog.listCategories.mockResolvedValue([
      { id: 1, code: "NETWORK", name: "Hạ tầng mạng", isActive: true },
    ]);
  });

  it("loads categories and exposes the add action for an authorized user", async () => {
    mockAllowedActions.add("mdm.customer.manage");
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
          React.createElement(SupportCategoriesPage, { catalog }),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(catalog.listCategories).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(renderer!.toJSON())).toContain("Hạ tầng mạng");
    expect(
      renderer!.root.findByProps({ "aria-label": "Thêm khách hàng mới" }),
    ).toBeDefined();
  });

  it("uses the paged customer endpoint when it is available", async () => {
    const listCategoriesPage = jest.fn().mockResolvedValue({
      items: [{ id: 3, code: "CUST-003", name: "Khách hàng Ba", isActive: true }],
      nextLink: "page-2",
    });
    const pagedCatalog: jest.Mocked<ISupportCatalogManagement> = {
      ...catalog,
      listCategories: jest.fn(),
      listCategoriesPage,
    };
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(
        React.createElement(MemoryRouter, null, React.createElement(SupportCategoriesPage, { catalog: pagedCatalog })),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(listCategoriesPage).toHaveBeenCalledWith(
      expect.objectContaining({ nextLink: undefined, pageSize: 10 }),
    );
    expect(pagedCatalog.listCategories).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer!.toJSON())).toContain("Khách hàng Ba");
  });

  it("does not expose customer import when customer-manage permission is missing", async () => {
    mockAllowedActions.add("mdm.import.execute");
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(MemoryRouter, null, React.createElement(SupportCategoriesPage, { catalog })));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderer!.root.findAllByProps({ "aria-label": "Import Excel" })).toHaveLength(0);
    expect(renderer!.root.findAllByProps({ "aria-label": "Thêm khách hàng mới" })).toHaveLength(0);
    expect(JSON.stringify(renderer!.toJSON())).not.toContain("Import Excel");
  });

  it("keeps customer import hidden when both customer-manage and import permissions are granted", async () => {
    const renderCustomerImport = jest.fn(() => null);
    mockAllowedActions.add("mdm.customer.manage");
    mockAllowedActions.add("mdm.import.execute");
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(
        MemoryRouter,
        null,
        React.createElement(SupportCategoriesPage, { catalog, renderCustomerImport }),
      ));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderer!.root.findAllByProps({ "aria-label": "Import khách hàng" })).toHaveLength(0);
    expect(renderCustomerImport).toHaveBeenCalledWith(expect.objectContaining({ isOpen: false }));
  });
});
