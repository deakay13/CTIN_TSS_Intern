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
  ticketDeviceId: 501,
  deviceOptions: [
    { device: { id: 501, code: "DEV-1", serialNumber: "OLD-1", normalizedSerial: "OLD-1", status: "Operating", vendorId: 7, projectIds: [3] }, isTicketDevice: true, eligible: true },
    { device: { id: 502, code: "DEV-2", serialNumber: "OLD-2", normalizedSerial: "OLD-2", status: "Operating", vendorId: 8, projectIds: [3] }, isTicketDevice: false, eligible: true },
    { device: { id: 503, code: "DEV-3", serialNumber: "OLD-3", normalizedSerial: "OLD-3", status: "Operating", vendorId: 8, projectIds: [3] }, isTicketDevice: false, eligible: false, disabledReason: "ACTIVE_RMA_EXISTS" },
  ],
  existingTicketRmas: [],
} as any;

describe("useRmaCreateVM", () => {
  test("keeps Project Devices empty until a two-character search is debounced", async () => {
    const ticketPrepared = {
      ...prepared,
      devices: [prepared.devices[0]],
      deviceOptions: [prepared.deviceOptions[0]],
    };
    const service = {
      prepareCreate: jest.fn().mockResolvedValue(ticketPrepared),
      searchCreateDevices: jest.fn().mockResolvedValue(prepared.deviceOptions.slice(1)),
      create: jest.fn(),
    };
    const hook = await renderHook(() => useRmaCreateVM({
      isOpen: true, ticketId: 42, actor, service: service as any,
    }), {});

    expect(service.prepareCreate).toHaveBeenNthCalledWith(1, 42, actor, "ticket");
    expect(hook.getResult().prepared.deviceOptions).toHaveLength(1);
    expect(hook.getResult().filteredDeviceOptions).toEqual([]);
    expect(hook.getResult().projectDevicesState).toBe("idle");

    jest.useFakeTimers();
    act(() => hook.getResult().setDeviceSearch("D"));
    act(() => { jest.advanceTimersByTime(300); });
    expect(service.searchCreateDevices).not.toHaveBeenCalled();

    act(() => hook.getResult().setDeviceSearch("DE"));
    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
      await Promise.resolve();
    });
    jest.useRealTimers();

    expect(service.searchCreateDevices).toHaveBeenCalledWith(42, actor, "DE", 20);
    expect(hook.getResult().prepared.deviceOptions).toHaveLength(3);
    expect(hook.getResult().projectDevicesState).toBe("ready");
    hook.unmount();
  });

  test("ignores a Device search response after the panel closes", async () => {
    const ticketPrepared = {
      ...prepared,
      devices: [prepared.devices[0]],
      deviceOptions: [prepared.deviceOptions[0]],
    };
    let resolveProjectDevices!: (value: typeof prepared.deviceOptions) => void;
    const projectDevices = new Promise<typeof prepared.deviceOptions>((resolve) => { resolveProjectDevices = resolve; });
    const service = {
      prepareCreate: jest.fn().mockResolvedValue(ticketPrepared),
      searchCreateDevices: jest.fn().mockReturnValue(projectDevices),
      create: jest.fn(),
    };
    const hook = await renderHook(({ isOpen }: { isOpen: boolean }) => useRmaCreateVM({
      isOpen, ticketId: 42, actor, service: service as any,
    }), { isOpen: true });

    await act(async () => {
      hook.getResult().setDeviceSearch("DEV");
      await new Promise<void>((resolve) => setTimeout(resolve, 350));
    });
    expect(hook.getResult().projectDevicesState).toBe("loading");

    await hook.rerender({ isOpen: false });
    await act(async () => {
      resolveProjectDevices(prepared.deviceOptions);
      await Promise.resolve();
    });

    expect(hook.getResult().state).toBe("idle");
    expect(hook.getResult().projectDevicesState).toBe("idle");
    expect(hook.getResult().prepared.deviceOptions).toHaveLength(1);
    hook.unmount();
  });

  test("logs JSON timing for every panel preparation without a debug flag", async () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const service = { prepareCreate: jest.fn().mockResolvedValue(prepared), create: jest.fn() };
    const hook = await renderHook(() => useRmaCreateVM({
      isOpen: true, ticketId: 42, actor, service: service as any,
    }), {});

    const logs = info.mock.calls.map(([value]) => JSON.parse(String(value)));
    const started = logs.find((entry) => entry.event === "RMA_CREATE_PANEL_LOAD_STARTED");
    const completed = logs.find((entry) => entry.event === "RMA_CREATE_PANEL_LOAD_COMPLETED");
    expect(started).toEqual(expect.objectContaining({ ticketId: 42, correlationId: expect.any(String) }));
    expect(completed).toEqual(expect.objectContaining({
      ticketId: 42,
      correlationId: started.correlationId,
      durationMs: expect.any(Number),
      eligibleDeviceCount: 2,
    }));
    hook.unmount();
  });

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
      hook.getResult().setField("vendorRmaNumber", "RMA-100");
      hook.getResult().setField("vendorSrNumber", "SR-100");
    });
    expect(hook.getResult().draft.vendorId).toBe(8);
    const stableKey = hook.getResult().operationKey;
    await act(async () => { await hook.getResult().submit(); });
    await act(async () => { await hook.getResult().confirmSubmit(); await flushPromises(); });
    expect(hook.getResult().error).toContain("Không thể lưu");
    expect(hook.getResult().draft.notes).toBe("Giữ nội dung này");
    await act(async () => { await hook.getResult().submit(); });
    await act(async () => { await hook.getResult().confirmSubmit(); await flushPromises(); });
    expect(service.create.mock.calls[0][0].openOperationKey).toBe(stableKey);
    expect(service.create.mock.calls[1][0].openOperationKey).toBe(stableKey);
    expect(hook.getResult().successId).toBe(31);
    hook.unmount();
  });

  test("shows a validation summary before calling the service", async () => {
    const service = { prepareCreate: jest.fn().mockResolvedValue({ ...prepared, defaults: {} }), create: jest.fn() };
    const hook = await renderHook(() => useRmaCreateVM({ isOpen: true, ticketId: 42, actor, service: service as any }), {});
    await act(async () => { await hook.getResult().submit(); });
    expect(hook.getResult().validationSummary).toHaveLength(5);
    expect(hook.getResult().fieldErrors).toEqual(expect.objectContaining({
      vendorRmaNumber: "Nhập mã RMA hãng.",
      vendorSrNumber: "Nhập mã SR hãng.",
    }));
    expect(service.create).not.toHaveBeenCalled();
    hook.unmount();
  });

  test("passes the new serial candidate when creating a replacement RMA", async () => {
    const service = {
      prepareCreate: jest.fn().mockResolvedValue(prepared),
      create: jest.fn().mockResolvedValue({ id: 31 }),
    };
    const hook = await renderHook(() => useRmaCreateVM({
      isOpen: true, ticketId: 42, actor, service: service as any,
    }), {});
    act(() => {
      hook.getResult().setField("outcomeType", "Replacement");
      hook.getResult().setField("newSerialCandidate", " NEW-01 ");
      hook.getResult().setField("vendorRmaNumber", "RMA-100");
      hook.getResult().setField("vendorSrNumber", "SR-100");
    });

    await act(async () => { await hook.getResult().submit(); await flushPromises(); });

    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({
      outcomeType: "Replacement",
      newSerialCandidate: "NEW-01",
    }));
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
      hook.getResult().setField("vendorRmaNumber", "RMA-100");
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

  test("defaults to the Ticket Device and filters out ineligible Devices from search results", async () => {
    const service = { prepareCreate: jest.fn().mockResolvedValue(prepared), create: jest.fn() };
    const bulkService = { createMany: jest.fn() };
    const hook = await renderHook(() => useRmaCreateVM({
      isOpen: true, ticketId: 42, actor, service: service as any, bulkService: bulkService as any,
    }), {});

    expect(hook.getResult().mode).toBe("single");
    expect(hook.getResult().selectedDeviceIds).toEqual([501]);
    act(() => {
      hook.getResult().setMode("multiple");
      hook.getResult().setDeviceSearch("DEV");
    });
    const filteredIds = hook.getResult().filteredDeviceOptions.map((item: any) => item.device.id);
    expect(filteredIds).toEqual([501, 502]);
    expect(filteredIds).not.toContain(503);
    hook.unmount();
  });

  test("keeps failed Device operation keys stable when retrying a partial bulk result", async () => {
    const service = { prepareCreate: jest.fn().mockResolvedValue(prepared), create: jest.fn() };
    const bulkService = {
      createMany: jest.fn()
        .mockImplementationOnce(async (_command, onProgress) => {
          onProgress?.({ completed: 1, total: 2, deviceId: 501 });
          onProgress?.({ completed: 2, total: 2, deviceId: 502 });
          return {
            items: [
              { deviceId: 501, kind: "created", rmaCase: { id: 31, code: "RMA-31" } },
              { deviceId: 502, kind: "failed", errorCode: "RMA_OPERATION_FAILED", message: "Lỗi" },
            ],
            createdCount: 1,
            failedCount: 1,
          };
        })
        .mockResolvedValueOnce({
          items: [{ deviceId: 502, kind: "created", rmaCase: { id: 32, code: "RMA-32" } }],
          createdCount: 1,
          failedCount: 0,
        }),
    };
    let keyIndex = 0;
    const hook = await renderHook(() => useRmaCreateVM({
      isOpen: true,
      ticketId: 42,
      actor,
      service: service as any,
      bulkService: bulkService as any,
      createOperationKey: () => `stable-operation-${++keyIndex}`,
    }), {});
    act(() => {
      hook.getResult().setMode("multiple");
      hook.getResult().toggleDevice(502);
      hook.getResult().setBulkItemField(501, "vendorSrNumber", " SR-501 ");
      hook.getResult().setBulkItemField(501, "vendorRmaNumber", " RMA-501 ");
      hook.getResult().setBulkItemField(502, "vendorSrNumber", "SR-502");
    });
    await act(async () => { await hook.getResult().submit(); });
    expect(hook.getResult().confirmation).toMatchObject({ caseCount: 2, ticketCode: "TKT-42" });
    await act(async () => { await hook.getResult().confirmSubmit(); await flushPromises(); });
    expect(hook.getResult().resultState).toBe("partial-success");
    const originalKey = bulkService.createMany.mock.calls[0][0].items.find((entry) => entry.oldDeviceId === 502).openOperationKey;
    expect(bulkService.createMany.mock.calls[0][0].items).toEqual([
      expect.objectContaining({ oldDeviceId: 501, vendorSrNumber: "SR-501", vendorRmaNumber: "RMA-501" }),
      expect.objectContaining({ oldDeviceId: 502, vendorSrNumber: "SR-502", vendorRmaNumber: undefined }),
    ]);
    await act(async () => { await hook.getResult().retryFailed(); await flushPromises(); });
    expect(bulkService.createMany.mock.calls[1][0].items).toEqual([
      expect.objectContaining({ oldDeviceId: 502, openOperationKey: originalKey, vendorSrNumber: "SR-502" }),
    ]);
    expect(hook.getResult().resultState).toBe("success");
    hook.unmount();
  });

  test("requires confirmation before creating for a Device different from the Ticket Device", async () => {
    const service = { prepareCreate: jest.fn().mockResolvedValue(prepared), create: jest.fn().mockResolvedValue({ id: 33 }) };
    const hook = await renderHook(() => useRmaCreateVM({ isOpen: true, ticketId: 42, actor, service: service as any }), {});
    act(() => {
      hook.getResult().selectDevice(502);
      hook.getResult().setField("vendorRmaNumber", "RMA-100");
      hook.getResult().setField("vendorSrNumber", "SR-100");
    });

    await act(async () => { await hook.getResult().submit(); });

    expect(service.create).not.toHaveBeenCalled();
    expect(hook.getResult().confirmation).toMatchObject({ caseCount: 1, ticketCode: "TKT-42", mode: "single" });
    await act(async () => { await hook.getResult().confirmSubmit(); await flushPromises(); });
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ oldDeviceId: 502 }));
    expect(hook.getResult().successId).toBe(33);
    hook.unmount();
  });

  test("requires confirmation before discarding extra selections when returning to single mode", async () => {
    const service = { prepareCreate: jest.fn().mockResolvedValue(prepared), create: jest.fn() };
    const hook = await renderHook(() => useRmaCreateVM({ isOpen: true, ticketId: 42, actor, service: service as any }), {});
    act(() => {
      hook.getResult().setMode("multiple");
      hook.getResult().toggleDevice(502);
    });
    act(() => hook.getResult().setMode("single"));
    expect(hook.getResult().mode).toBe("multiple");
    expect(hook.getResult().discardSelectionConfirmation).toBe(true);
    act(() => hook.getResult().confirmDiscardSelections());
    expect(hook.getResult().mode).toBe("single");
    expect(hook.getResult().selectedDeviceIds).toEqual([501]);
    hook.unmount();
  });
});
