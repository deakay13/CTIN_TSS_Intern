import * as React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { SupportProjectsPage } from "@features/supportCatalog/pages/SupportProjectsPage";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const catalog: jest.Mocked<ISupportCatalogManagement> = {
  listProjects: jest.fn().mockResolvedValue([]),
  saveProject: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 100 })),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn().mockResolvedValue({}),
  listCategories: jest.fn().mockResolvedValue([]),
  saveCategory: jest.fn().mockResolvedValue({}),
};

describe("SupportProjectsPage", () => {
  it("requires an explicit region and saves the selected support project", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(MemoryRouter, null, React.createElement(SupportProjectsPage, { catalog }))); });

    expect(renderer!.root.findByProps({ "data-project-region": "" }).props.value).toBe("");
    const inputs = renderer!.root.findAllByType("input");
    act(() => { inputs[0].props.onChange({ target: { value: "HTKT-S-01" } }); });
    act(() => { renderer!.root.findAllByType("input")[1].props.onChange({ target: { value: "Khách hàng Nam" } }); });
    act(() => { renderer!.root.findAllByType("input")[2].props.onChange({ target: { value: "2026-01-01" } }); });
    act(() => { renderer!.root.findAllByType("input")[3].props.onChange({ target: { value: "2026-12-31" } }); });
    act(() => { renderer!.root.findByProps({ "data-project-region": "" }).props.onChange({ target: { value: "South" } }); });
    await act(async () => {
      renderer!.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
      await Promise.resolve(); await Promise.resolve();
    });

    expect(catalog.saveProject).toHaveBeenCalledWith(expect.objectContaining({ code: "HTKT-S-01", owningRegion: "South" }), undefined);
  });
});
