import { act } from "react-test-renderer";
import { useProjectImportHistoryVM } from "@features/supportImport/viewmodels/useProjectImportHistoryVM";
import type {
  IProjectImportHistoryEntry,
  IProjectImportHistoryService,
} from "@features/supportImport/models/IProjectImportHistory";
import { renderHook } from "../../../helpers/renderHook";

function entry(id: number, importedAt: string, hasSnapshot = true): IProjectImportHistoryEntry {
  return {
    id, code: `IMP-${id}`, fileName: `${id}.xlsx`, importedAt, importedByName: "Tester",
    importedByEmail: "tester@example.test", totalRows: 1, newRows: 1, skippedRows: 0,
    failedRows: 0, conflictRows: 0, status: "Completed", hasSnapshot,
  };
}

describe("useProjectImportHistoryVM", () => {
  it("retries a failed initial list and appends a next page without duplicate entries", async () => {
    const first = entry(1, "2026-09-01T00:00:00Z");
    const second = entry(2, "2026-09-02T00:00:00Z");
    const list = jest.fn()
      .mockRejectedValueOnce(new Error("Không thể tải lịch sử"))
      .mockResolvedValueOnce({ items: [first], nextLink: "cursor-2" })
      .mockResolvedValueOnce({ items: [first, second] });
    const service = { list, read: jest.fn(), save: jest.fn() } as IProjectImportHistoryService;
    const hook = await renderHook(() => useProjectImportHistoryVM(service), {});

    expect(hook.getResult().error).toBe("Không thể tải lịch sử");
    await act(async () => { await hook.getResult().reload(); });
    expect(hook.getResult().entries).toEqual([first]);
    expect(hook.getResult().nextLink).toBe("cursor-2");

    await act(async () => { await hook.getResult().loadMore(); });

    expect(list.mock.calls).toEqual([[undefined], [undefined], ["cursor-2"]]);
    expect(hook.getResult().entries.map(item => item.id)).toEqual([1, 2]);
    expect(hook.getResult().error).toBeNull();
  });
});
