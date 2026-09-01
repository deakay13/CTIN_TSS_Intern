/** @jest-environment jsdom */
import { act } from "react-test-renderer";
import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import { useRmaCreateVM } from "@features/rma/viewmodels/useRmaCreateVM";
import { flushPromises, renderHook } from "../../../helpers/renderHook";

const actor = { email: "user@ctin.vn", displayName: "Nguyễn Văn A", employeeId: 17 };
const prepared = {
  eligible: true,
  source: { ticketId: 42, ticketCode: "TKT-42", customerId: 2, projectId: 3 },
  devices: [
    { id: 501, code: "DEV-1", serialNumber: "OLD-1", normalizedSerial: "OLD-1", status: "Operating", vendorId: 7, projectIds: [3] },
    { id: 502, code: "DEV-2", serialNumber: "OLD-2", normalizedSerial: "OLD-2", status: "Operating", vendorId: 8, projectIds: [3] },
  ],
  owners: [{ id: 17, email: actor.email, displayName: actor.displayName, active: true }],
  vendors: [{ id: 7, code: "V1", name: "Vendor 1", active: true }, { id: 8, code: "V2", name: "Vendor 2", active: true }],
  defaults: { oldDeviceId: 501, ownerId: 17, vendorId: 7 },
} as any;

describe("useRmaCreateVM", () => {
  test("prefills, updates vendor with Device and keeps the operation key/draft across retry", async () => {
    const service = {
      prepareCreate: jest.fn().mockResolvedValue(prepared),
      create: jest.fn()
        .mockRejectedValueOnce(new RmaDomainError("RMA_OPERATION_FAILED", "down"))
        .mockResolvedValueOnce({ id: 31 }),
    };
    const hook = await renderHook(() => useRmaCreateVM({
      isOpen: true, ticketId: 42, actor, service: service as any,
      now: () => new Date("2026-08-28T08:00:00Z"), createOperationKey: () => "open-stable-12345678",
    }), {});
    expect(hook.getResult().draft).toMatchObject({ oldDeviceId: 501, ownerId: 17, vendorId: 7, rmaCreatedAt: "2026-08-28" });
    act(() => {
      hook.getResult().selectDevice(502);
      hook.getResult().setField("notes", "Giữ nội dung này");
    });
    expect(hook.getResult().draft.vendorId).toBe(8);
    const stableKey = hook.getResult().operationKey;
    await act(async () => { await hook.getResult().submit(); await flushPromises(); });
    expect(hook.getResult().error).toContain("Không thể lưu");
    expect(hook.getResult().draft.notes).toBe("Giữ nội dung này");
    await act(async () => { await hook.getResult().submit(); await flushPromises(); });
    expect(service.create.mock.calls[0][0].openOperationKey).toBe(stableKey);
    expect(service.create.mock.calls[1][0].openOperationKey).toBe(stableKey);
    expect(hook.getResult().successId).toBe(31);
    hook.unmount();
  });

  test("shows a validation summary before calling the service", async () => {
    const service = { prepareCreate: jest.fn().mockResolvedValue({ ...prepared, defaults: {} }), create: jest.fn() };
    const hook = await renderHook(() => useRmaCreateVM({ isOpen: true, ticketId: 42, actor, service: service as any }), {});
    await act(async () => { await hook.getResult().submit(); });
    expect(hook.getResult().validationSummary).toHaveLength(3);
    expect(service.create).not.toHaveBeenCalled();
    hook.unmount();
  });

  test("submits authorized backfill with one stable parent operation key", async () => {
    const service = {
      prepareCreate: jest.fn().mockResolvedValue(prepared),
      create: jest.fn().mockResolvedValue({ id: 31, version: 'W/"1"' }),
    };
    const workflow = {
      backfill: jest.fn().mockResolvedValue({ id: 31, version: 'W/"6"', status: "Closed" }),
    };
    const hook = await renderHook(() => useRmaCreateVM({
      isOpen: true,
      ticketId: 42,
      actor,
      service: service as any,
      workflow: workflow as any,
      canCorrect: true,
      now: () => new Date("2026-08-28T08:00:00Z"),
      createOperationKey: () => "open-backfill-12345678",
    }), {});
    act(() => {
      hook.getResult().setField("vendorSrNumber", "SR-100");
      hook.getResult().setField("rmaCreatedAt", "2026-08-20");
      hook.getResult().setField("outcomeType", "Repair");
      hook.getResult().setField("targetStatus", "Closed");
      hook.getResult().setField("backfillReason", "Nhập hồ sơ giấy đã hoàn tất");
      hook.getResult().setField("submittedToVendorAt", "2026-08-21");
      hook.getResult().setField("vendorProcessingAt", "2026-08-22");
      hook.getResult().setField("goodDeviceReceivedAt", "2026-08-23");
      hook.getResult().setField("customerInstalledAt", "2026-08-24");
    });
    await act(async () => { await hook.getResult().submit(); await flushPromises(); });
    expect(workflow.backfill).toHaveBeenCalledWith(expect.objectContaining({
      rmaCaseId: 31,
      expectedVersion: 'W/"1"',
      operationKey: "open-backfill-12345678",
      targetStatus: "Closed",
      outcomeType: "Repair",
    }));
    expect(hook.getResult().successId).toBe(31);
    hook.unmount();
  });
});
