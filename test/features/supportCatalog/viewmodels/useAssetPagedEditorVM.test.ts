import { act } from "react-test-renderer";

import { renderHook } from "../../../helpers/renderHook";
import { useAssetPagedEditorVM } from "../../../../src/features/supportCatalog/viewmodels/useAssetPagedEditorVM";

const pageOneAsset = {
  id: 1,
  assetCode: "TB-001",
  assetName: "Thiết bị Một",
  serialNumber: "SN-001",
  vendorName: "Cisco",
  partNumber: "PN-001",
  status: "Operating" as const,
};

describe("useAssetPagedEditorVM", () => {
  it("moves through SharePoint nextLink tokens without loading every asset", async () => {
    const list = jest.fn().mockResolvedValue([pageOneAsset]);
    const listPage = jest.fn()
      .mockResolvedValueOnce({ items: [pageOneAsset], nextLink: "page-2" })
      .mockResolvedValueOnce({ items: [{ ...pageOneAsset, id: 2, assetCode: "TB-002" }], nextLink: "page-3" })
      .mockResolvedValueOnce({ items: [pageOneAsset], nextLink: "page-2" });
    const save = jest.fn();
    const editor = { list, listPage, save };

    const rendered = await renderHook(
      () => useAssetPagedEditorVM(editor),
      {},
    );

    expect(list).not.toHaveBeenCalled();
    expect(listPage).toHaveBeenCalledWith({ nextLink: undefined, pageSize: 10 });
    expect(rendered.getResult().canNextPage).toBe(true);

    await act(async () => {
      await rendered.getResult().loadNextPage();
    });
    expect(listPage).toHaveBeenLastCalledWith({ nextLink: "page-2", pageSize: 10 });
    expect(rendered.getResult().records.map((item) => item.assetCode)).toEqual(["TB-002"]);
    expect(rendered.getResult().canPreviousPage).toBe(true);

    await act(async () => {
      await rendered.getResult().loadPreviousPage();
    });
    expect(listPage).toHaveBeenLastCalledWith({ nextLink: undefined, pageSize: 10 });
    expect(rendered.getResult().currentPage).toBe(1);
    rendered.unmount();
  });
});
