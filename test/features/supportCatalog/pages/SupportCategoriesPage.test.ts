import * as React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { SupportCategoriesPage } from "@features/supportCatalog/pages/SupportCategoriesPage";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const catalog: jest.Mocked<ISupportCatalogManagement> = {
  listProjects: jest.fn(), saveProject: jest.fn(),
  listAssets: jest.fn(), saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue([{ id: 1, code: "NETWORK", name: "Hạ tầng mạng", isActive: true }]),
  saveCategory: jest.fn().mockResolvedValue({ id: 2, code: "SECURITY", name: "An toàn thông tin", isActive: true }),
};

describe("SupportCategoriesPage", () => {
  it("loads categories and saves a new category through the management contract", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(MemoryRouter, null, React.createElement(SupportCategoriesPage, { catalog }))); });

    expect(renderer!.root.findByProps({ "data-catalog-code": "NETWORK" }).children).toContain("Hạ tầng mạng");
    const inputs = renderer!.root.findAllByType("input");
    act(() => { inputs[0].props.onChange({ target: { value: "security" } }); });
    act(() => { renderer!.root.findAllByType("input")[1].props.onChange({ target: { value: "An toàn thông tin" } }); });
    expect(renderer!.root.findAllByType("input")[0].props.value).toBe("security");
    await act(async () => {
      renderer!.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(catalog.saveCategory).toHaveBeenCalledWith(
      expect.objectContaining({ code: "SECURITY", name: "An toàn thông tin" }),
      undefined,
    );
  });
});
