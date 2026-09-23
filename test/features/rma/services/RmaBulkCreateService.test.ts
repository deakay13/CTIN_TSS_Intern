import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import { RmaBulkCreateService } from "@features/rma/services/RmaBulkCreateService";

const actor = { email: "actor@ctin.vn", displayName: "Nguyễn Văn A", employeeId: 17 };
const prepared = { eligible: true } as any;
const item = (oldDeviceId: number) => ({
  oldDeviceId,
  vendorId: 7,
  openOperationKey: `device-${oldDeviceId}-operation`,
  vendorSrNumber: `SR-${oldDeviceId}`,
  vendorRmaNumber: `RMA-HANG-${oldDeviceId}`,
});
const command = {
  actor,
  ticketId: 42,
  ownerId: 17,
  rmaCreatedAt: "2026-09-21",
  outcomeType: "Pending" as const,
  notes: "Tạo theo lô",
  items: [item(501), item(502), item(503)],
};
const rmaCase = (id: number, oldDeviceId: number) => ({
  id,
  code: `RMA-${id}`,
  oldDeviceId,
  ticketId: 42,
  status: "Draft",
}) as any;

describe("RmaBulkCreateService", () => {
  test("rejects an empty, duplicate, or over-limit command before creating any Case", async () => {
    const caseService = {
      prepareCreate: jest.fn().mockResolvedValue(prepared),
      createWithResult: jest.fn(),
    };
    const service = new RmaBulkCreateService(caseService as any);

    await expect(service.createMany({ ...command, items: [] })).rejects.toMatchObject({
      code: "RMA_REQUIRED_FIELD_MISSING",
    });
    await expect(service.createMany({ ...command, items: [item(501), { ...item(501), openOperationKey: "other-operation" }] }))
      .rejects.toMatchObject({ code: "RMA_DUPLICATE_DEVICE_SELECTION" });
    await expect(service.createMany({ ...command, items: Array.from({ length: 26 }, (_, index) => item(index + 1)) }))
      .rejects.toMatchObject({ code: "RMA_BULK_LIMIT_EXCEEDED" });
    expect(caseService.prepareCreate).not.toHaveBeenCalled();
    expect(caseService.createWithResult).not.toHaveBeenCalled();
  });

  test("keeps stable order and successful rows when another Device fails", async () => {
    const caseService = {
      prepareCreate: jest.fn().mockResolvedValue(prepared),
      createWithResult: jest.fn()
        .mockResolvedValueOnce({ rmaCase: rmaCase(1, 501), alreadyCreated: false })
        .mockRejectedValueOnce(new RmaDomainError("RMA_ACTIVE_CASE_EXISTS", "Thiết bị đã có RMA."))
        .mockResolvedValueOnce({ rmaCase: rmaCase(3, 503), alreadyCreated: false }),
    };
    const progress = jest.fn();

    const result = await new RmaBulkCreateService(caseService as any).createMany(command, progress);

    expect(result.items.map((entry) => [entry.deviceId, entry.kind])).toEqual([
      [501, "created"],
      [502, "failed"],
      [503, "created"],
    ]);
    expect(result).toMatchObject({ createdCount: 2, failedCount: 1 });
    expect(progress.mock.calls.map(([value]) => value.completed)).toEqual([1, 2, 3]);
    expect(caseService.createWithResult).toHaveBeenNthCalledWith(1, expect.objectContaining({
      oldDeviceId: 501,
      vendorSrNumber: "SR-501",
      vendorRmaNumber: "RMA-HANG-501",
    }));
  });

  test("treats an idempotently reconciled Case as success", async () => {
    const existing = rmaCase(10, 501);
    const caseService = {
      prepareCreate: jest.fn().mockResolvedValue(prepared),
      createWithResult: jest.fn().mockResolvedValue({ rmaCase: existing, alreadyCreated: true }),
    };

    const result = await new RmaBulkCreateService(caseService as any).createMany({ ...command, items: [item(501)] });

    expect(result.items).toEqual([{ deviceId: 501, kind: "already-created", rmaCase: existing }]);
    expect(result).toMatchObject({ createdCount: 1, failedCount: 0 });
  });

  test("rejects the whole operation when Ticket preparation is no longer eligible", async () => {
    const caseService = {
      prepareCreate: jest.fn().mockResolvedValue({ eligible: false, disabledReason: "RMA_PERMISSION_DENIED" }),
      createWithResult: jest.fn(),
    };

    await expect(new RmaBulkCreateService(caseService as any).createMany(command))
      .rejects.toMatchObject({ code: "RMA_PERMISSION_DENIED" });
    expect(caseService.createWithResult).not.toHaveBeenCalled();
  });
});
