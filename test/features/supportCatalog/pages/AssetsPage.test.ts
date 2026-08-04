import * as React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { AssetsPage } from "@features/supportCatalog/pages/AssetsPage";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const catalog: jest.Mocked<ISupportCatalogManagement> = {
  listProjects: jest.fn().mockResolvedValue([{ id: 10, code: "HTKT-N-01", customerName: "North", owningRegion: "North", customerServiceStartAt: new Date(), customerServiceEndAt: new Date("2027-01-01"), isActive: true }]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 11 })),
  listCategories: jest.fn().mockResolvedValue([]), saveCategory: jest.fn(),
};

describe("AssetsPage", () => {
  it("saves an asset only after an explicit support project selection", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(MemoryRouter, null, React.createElement(AssetsPage, { catalog }))); });
    expect(renderer!.root.findByProps({ "data-asset-project": "" }).props.value).toBe("");

    act(() => { renderer!.root.findAllByType("input")[0].props.onChange({ target: { value: "asset-n-02" } }); });
    act(() => { renderer!.root.findAllByType("input")[1].props.onChange({ target: { value: "sn-n-02" } }); });
    act(() => { renderer!.root.findByProps({ "data-asset-project": "" }).props.onChange({ target: { value: "10" } }); });
    await act(async () => {
      renderer!.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
      await Promise.resolve(); await Promise.resolve();
    });

    expect(catalog.saveAsset).toHaveBeenCalledWith(expect.objectContaining({ assetCode: "ASSET-N-02", serialNumber: "SN-N-02", supportProjectId: 10 }), undefined);
  });
});
