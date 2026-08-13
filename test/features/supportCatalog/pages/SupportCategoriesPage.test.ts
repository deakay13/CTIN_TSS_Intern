import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { SupportCategoriesPage } from "@features/supportCatalog/pages/SupportCategoriesPage";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

initializeIcons(undefined, { disableWarnings: true });

jest.mock("@features/supportCatalog/ui/MdmAccessContext", () => ({
  useMdmAccess: () => ({
    isLoading: false,
    access: { can: () => true, hasAnyAccess: true },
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
  it("loads categories and exposes the add action for an authorized user", async () => {
    let renderer: ReturnType<typeof create>;
    act(() => {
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
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      renderer!.root
        .findAllByType("td")
        .some((cell) => cell.children.includes("Hạ tầng mạng")),
    ).toBe(true);
    expect(
      renderer!.root.findByProps({ "aria-label": "Thêm khách hàng mới" }),
    ).toBeDefined();
  });
});
