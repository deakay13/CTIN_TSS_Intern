import { act, create } from "react-test-renderer";
import * as React from "react";
import { EMPTY_DRAFT, useProjectForm } from "../../../../src/features/supportCatalog/viewmodels/useProjectForm";
import { parseDateFilter, formatDateDisplay } from "../../../../src/features/supportCatalog/helpers/utils";

describe("useProjectForm - Unit Tests", () => {
  let onSaveMock: jest.Mock;
  let onAddDeviceIdsMock: jest.Mock;

  beforeEach(() => {
    onSaveMock = jest.fn().mockResolvedValue({});
    onAddDeviceIdsMock = jest.fn().mockResolvedValue({});
  });

  function TestHook({ callback }: { callback: (hookResult: any) => void }): JSX.Element | null {
    const result = useProjectForm(
      onSaveMock,
      parseDateFilter,
      formatDateDisplay,
      [{ value: "21", label: "Thiết bị 21" }],
      [{ value: "2", label: "PO 2" }],
      [{ id: 10, code: "CUST-10", name: "VNPT" }],
      jest.fn(),
      jest.fn(),
      {},
      onAddDeviceIdsMock,
    );
    callback(result);
    return null;
  }

  it("validates mandatory fields on handleSave when creating a project", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    await act(async () => {
      await hook.handleSave();
    });

    expect(hook.formError).toBe("Vui lòng nhập Mã dự án.");
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  it("validates date range Start Date < End Date", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.setDraft({
        ...EMPTY_DRAFT,
        code: "PRJ-001",
        projectName: "Test Project",
        customerName: "10",
        owningRegion: "North",
        customerServiceStartAt: "25/12/2026",
        customerServiceEndAt: "01/12/2026",
        slaDefinitionId: "1",
        isActive: true,
        status: "Active",
        deviceIds: ["21"],
      });
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(hook.formError).toBe("Thời hạn Service: Ngày bắt đầu không được lớn hơn hoặc bằng ngày kết thúc.");
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  it("calls onSave with formatted dates when draft is valid", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.setDraft({
        ...EMPTY_DRAFT,
        code: "PRJ-VALID",
        projectName: "Valid Project",
        customerName: "10",
        owningRegion: "North",
        customerServiceStartAt: "01/10/2026",
        customerServiceEndAt: "31/12/2026",
        slaDefinitionId: "3",
        isActive: true,
        status: "Active",
        deviceIds: ["21"],
      });
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(hook.formError).toBeUndefined();
    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "PRJ-VALID",
        slaDefinitionId: 3,
        deviceIds: [21],
        isActive: true,
      }),
      undefined
    );
  });

  it("allows a license or software project without a Device", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.setDraft({
        code: "PRJ-NO-DEVICE",
        projectName: "Dự án chưa có thiết bị",
        customerName: "10",
        customerServiceStartAt: "01/10/2026",
        customerServiceEndAt: "31/12/2026",
        deviceIds: [],
      });
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(hook.formError).toBeUndefined();
    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ deviceIds: [] }),
      undefined,
    );
  });

  it("locks the selected Customer and preselects the Device for guided creation", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.openAddModalForCustomerAndDevice({
        id: 10,
        code: "KH-010",
        name: "Khách hàng Mười",
        isActive: true,
      }, 42);
    });

    expect(hook.creationContext.customerCode).toBe("KH-010");
    expect(hook.draft.deviceIds).toEqual(["42"]);

    act(() => {
      hook.setDraft((current: any) => ({
        ...current,
        code: "PRJ-GUIDED",
        projectName: "Dự án hướng dẫn",
        customerName: "999",
        owningRegion: "North",
        customerServiceStartAt: "01/10/2026",
        customerServiceEndAt: "31/12/2026",
        deviceIds: ["43"],
      }));
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        customerName: "10",
        deviceIds: expect.arrayContaining([42, 43]),
      }),
      undefined,
    );
  });

  it("locks the selected Customer while leaving Device empty when it is skipped", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.openAddModalForCustomer({
        id: 10,
        code: "KH-010",
        name: "Khách hàng Mười",
        isActive: true,
      });
    });

    expect(hook.creationContext).toMatchObject({
      customerId: 10,
      customerCode: "KH-010",
    });
    expect(hook.requiredDeviceId).toBeUndefined();
    expect(hook.draft.deviceIds).toEqual([]);

    act(() => {
      hook.setDraft((current: any) => ({
        ...current,
        code: "PRJ-NO-SN",
        projectName: "Dự án license không có SN",
        customerName: "999",
        customerServiceStartAt: "01/10/2026",
        customerServiceEndAt: "31/12/2026",
      }));
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ customerName: "10", deviceIds: [] }),
      undefined,
    );
  });

  it("preselects and keeps the Device while allowing Customer selection when resuming from a Device row", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.openAddModalForDevice(42);
    });

    expect(hook.creationContext).toBeUndefined();
    expect(hook.requiredDeviceId).toBe(42);
    expect(hook.draft.customerName).toBe("");
    expect(hook.draft.deviceIds).toEqual(["42"]);

    act(() => {
      hook.setDraft((current: any) => ({
        ...current,
        code: "PRJ-RESUME",
        projectName: "Dự án nối lại",
        customerName: "10",
        customerServiceStartAt: "01/10/2026",
        customerServiceEndAt: "31/12/2026",
        deviceIds: [],
      }));
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        customerName: "10",
        deviceIds: [42],
      }),
      undefined,
    );
  });

  it("loads the existing default SLA when editing a project", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    await act(async () => {
      await hook.openEditModal({
        id: 42,
        code: "PRJ-042",
        projectName: "Dự án 42",
        customerId: 10,
        slaDefinitionId: 7,
        administrativeIsActive: true,
        etag: 'W/"5"',
      });
    });

    expect(hook.draft.slaDefinitionId).toBe("7");
    expect(hook.draft.etag).toBe('W/"5"');
  });

  it("seeds every existing PO when editing a multi-PO project", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    await act(async () => {
      await hook.openEditModal({
        id: 42,
        code: "PRJ-042",
        projectName: "Dự án 42",
        customerId: 10,
        poId: 2,
        poIds: [2, 3],
        administrativeIsActive: true,
        etag: 'W/"5"',
      });
    });

    expect(hook.draft.poId).toBe("2");
    expect(hook.draft.poIds).toEqual(["2", "3"]);
  });

  it("deduplicates selected POs before sending the project payload", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.setDraft({
        ...EMPTY_DRAFT,
        code: "PRJ-PO",
        projectName: "Dự án nhiều PO",
        customerName: "10",
        poId: "2",
        poIds: ["2", "2", "3"],
      });
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ poId: 2, poIds: [2, 3] }),
      undefined,
    );
  });

  it("opens an in-app confirmation before deactivating an existing project", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);
    await act(async () => {
      await hook.openEditModal({
        id: 42,
        code: "PRJ-042",
        projectName: "Dự án 42",
        customerId: 10,
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        administrativeIsActive: true,
        etag: 'W/"5"',
      });
    });
    act(() => hook.setDraft((current: any) => ({ ...current, administrativeIsActive: false })));

    await act(async () => hook.handleSave());

    expect(hook.isConfirmationOpen).toBe(true);
    expect(onSaveMock).not.toHaveBeenCalled();

    act(() => hook.cancelConfirmation());
    expect(hook.isConfirmationOpen).toBe(false);

    await act(async () => hook.handleSave());
    await act(async () => hook.confirmSave());
    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ administrativeIsActive: false }),
      42,
    );
  });

  it("uses the additive Device command when an edit changes no Project fields", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);
    await act(async () => {
      await hook.openEditModal({
        id: 42,
        code: "PRJ-042",
        projectName: "Dự án 42",
        customerId: 10,
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        deviceIds: [21],
        administrativeIsActive: true,
        etag: 'W/"5"',
      });
    });
    act(() => hook.setDraft((current: any) => ({ ...current, deviceIds: ["21", "22"] })));

    await act(async () => hook.handleSave());

    expect(onAddDeviceIdsMock).toHaveBeenCalledWith(42, [22]);
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  it("keeps a normal Project update when adding a Device with another field change", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);
    await act(async () => {
      await hook.openEditModal({
        id: 42,
        code: "PRJ-042",
        projectName: "Dự án 42",
        customerId: 10,
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        deviceIds: [21],
        administrativeIsActive: true,
        etag: 'W/"5"',
      });
    });
    act(() => hook.setDraft((current: any) => ({
      ...current,
      projectName: "Dự án 42 đã sửa",
      deviceIds: ["21", "22"],
    })));

    await act(async () => hook.handleSave());

    expect(onAddDeviceIdsMock).not.toHaveBeenCalled();
    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ projectName: "Dự án 42 đã sửa", deviceIds: [21, 22] }),
      42,
    );
  });

  it("derives the customer warning from the Service end date", () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 7, 26));
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    try {
      act(() => {
        hook.setDraft({
          ...EMPTY_DRAFT,
          customerServiceEndAt: "10/10/2026",
        });
      });

      expect(hook.customerWarning).toBe("WARNING");
      expect(hook.draft.customerWarning).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
