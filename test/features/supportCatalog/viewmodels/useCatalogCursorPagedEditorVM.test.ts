import { act } from "react-test-renderer";

import { renderHook } from "../../../helpers/renderHook";
import { useCatalogCursorPagedEditorVM } from "../../../../src/features/supportCatalog/viewmodels/useCatalogCursorPagedEditorVM";

interface IRecord {
  readonly id: number;
  readonly code: string;
}

describe("useCatalogCursorPagedEditorVM", () => {
  it("maps access failures to the user-facing access message", async () => {
    const editor = {
      list: jest.fn(),
      listPage: jest.fn().mockRejectedValue(new Error("Mã lỗi 403. UnauthorizedAccessException")),
      save: jest.fn(),
    };

    const rendered = await renderHook(
      () => useCatalogCursorPagedEditorVM<IRecord, Record<string, never>>(editor, "Không thể tải dữ liệu.", "Khách hàng"),
      {},
    );

    expect(rendered.getResult().error).toBe(
      "Bạn không có quyền truy cập vào Khách hàng của hệ thống TSS.",
    );
    rendered.unmount();
  });

  it("follows nextLink and returns to the cached previous cursor", async () => {
    const list = jest.fn().mockResolvedValue([] as IRecord[]);
    const listPage = jest.fn()
      .mockResolvedValueOnce({ items: [{ id: 1, code: "CUST-001" }], nextLink: "page-2" })
      .mockResolvedValueOnce({ items: [{ id: 2, code: "CUST-002" }], nextLink: undefined })
      .mockResolvedValueOnce({ items: [{ id: 1, code: "CUST-001" }], nextLink: "page-2" });
    const editor = { list, listPage, save: jest.fn() };

    const rendered = await renderHook(
      () => useCatalogCursorPagedEditorVM<IRecord, Record<string, never>>(
        editor,
        "Không thể tải dữ liệu.",
      ),
      {},
    );

    expect(list).not.toHaveBeenCalled();
    expect(listPage).toHaveBeenCalledWith({ nextLink: undefined, pageSize: 10 });

    await act(async () => {
      await rendered.getResult().loadNextPage();
    });
    expect(listPage).toHaveBeenLastCalledWith({ nextLink: "page-2", pageSize: 10 });
    expect(rendered.getResult().records.map((item) => item.code)).toEqual(["CUST-002"]);
    expect(rendered.getResult().canPreviousPage).toBe(true);

    await act(async () => {
      await rendered.getResult().loadPreviousPage();
    });
    expect(listPage).toHaveBeenLastCalledWith({ nextLink: undefined, pageSize: 10 });
    expect(rendered.getResult().currentPage).toBe(1);
    rendered.unmount();
  });
});
