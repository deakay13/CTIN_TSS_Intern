import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import { RmaBulkSubmitService } from "@features/rma/services/RmaBulkSubmitService";

describe("RmaBulkSubmitService", () => {
  test("submits concurrently, keeps stable results with partial failures and reports progress", async () => {
    const submitToVendor = jest.fn()
      .mockResolvedValueOnce({ status: "SubmittedToVendor" })
      .mockRejectedValueOnce(new RmaDomainError("RMA_CONCURRENT_UPDATE", "Hồ sơ đã thay đổi."));
    const service = new RmaBulkSubmitService({ submitToVendor } as any);
    const progress = jest.fn();
    const items = [
      { id: 1, code: "RMA-1", version: "v1" },
      { id: 2, code: "RMA-2", version: "v2" },
    ] as any;

    const result = await service.submitMany(
      { email: "user@ctin.vn", displayName: "User" },
      items,
      { 1: "bulk-1", 2: "bulk-2" },
      "2026-09-24T08:00:00.000Z",
      progress,
    );

    expect(submitToVendor).toHaveBeenNthCalledWith(1, expect.objectContaining({ rmaCaseId: 1, expectedVersion: "v1", operationKey: "bulk-1" }));
    expect(submitToVendor).toHaveBeenNthCalledWith(2, expect.objectContaining({ rmaCaseId: 2, expectedVersion: "v2", operationKey: "bulk-2" }));
    expect(result).toEqual([
      { rmaCaseId: 1, code: "RMA-1", kind: "submitted" },
      { rmaCaseId: 2, code: "RMA-2", kind: "failed", errorCode: "RMA_CONCURRENT_UPDATE", message: "Hồ sơ đã thay đổi." },
    ]);
    expect(progress).toHaveBeenLastCalledWith({ completed: 2, total: 2 });
  });

  test("limits concurrent submissions to four", async () => {
    let active = 0;
    let maxActive = 0;
    const submitToVendor = jest.fn(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
    });
    const items = Array.from({ length: 9 }, (_, index) => ({ id: index + 1, code: `RMA-${index + 1}`, version: `v${index + 1}` })) as any;

    await new RmaBulkSubmitService({ submitToVendor } as any).submitMany(
      { email: "user@ctin.vn", displayName: "User" },
      items,
      Object.fromEntries(items.map((item: any) => [item.id, `bulk-${item.id}`])),
      "2026-09-24T08:00:00.000Z",
    );

    expect(maxActive).toBe(4);
  });

  test("does not expose unexpected error details", async () => {
    const service = new RmaBulkSubmitService({ submitToVendor: jest.fn().mockRejectedValue(new Error("secret payload")) } as any);
    const result = await service.submitMany(
      { email: "user@ctin.vn", displayName: "User" },
      [{ id: 1, code: "RMA-1", version: "v1" }] as any,
      { 1: "bulk-1" },
      "2026-09-24T08:00:00.000Z",
    );
    expect(result[0]).toMatchObject({ kind: "failed", errorCode: "RMA_OPERATION_FAILED", message: "Không thể gửi hồ sơ RMA này sang hãng." });
  });
});
