import { act, create } from "react-test-renderer";
import * as React from "react";
import { parseAssetFormDate, useAssetForm } from "../../../../src/features/supportCatalog/viewmodels/useAssetForm";

describe("useAssetForm - Unit Tests", () => {
  let onSaveMock: jest.Mock;

  beforeEach(() => {
    onSaveMock = jest.fn().mockResolvedValue({});
  });

  it("parses the date format emitted by DateField", () => {
    expect(parseAssetFormDate("14/08/2026")?.toISOString()).toBe("2026-08-14T00:00:00.000Z");
    expect(parseAssetFormDate("30/08/2026")?.toISOString()).toBe("2026-08-30T00:00:00.000Z");
  });

  it("shows a validation message instead of throwing for an invalid date", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.setDraft({
        assetCode: "AST-INVALID-DATE",
        assetName: "Thiết bị kiểm tra ngày",
        assetType: "Switch",
        techGroup: "Network",
        serialNumber: "SN-INVALID-DATE",
        vendorName: "Cisco",
        partNumber: "PN-INVALID-DATE",
        installationLocation: "",
        warrantyStartAt: "31/02/2026",
        warrantyEndAt: "30/08/2026",
        supportProjectId: 10,
        status: "Operating",
      });
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(hook.formError).toBe("Ngày hỗ trợ không hợp lệ. Vui lòng nhập theo định dạng ngày/tháng/năm.");
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  function TestHook({ callback, onCreated }: { callback: (hookResult: any) => void; onCreated?: jest.Mock }): JSX.Element | null {
    const result = useAssetForm(onSaveMock, onCreated);
    callback(result);
    return null;
  }

  it("validates required fields on save", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    await act(async () => {
      await hook.handleSave();
    });

    expect(hook.formError).toBe("Vui lòng nhập Mã thiết bị.");
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  it("saves valid asset draft", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.setDraft({
        assetCode: "AST-999",
        assetName: "Cisco Catalyst 9300",
        assetType: "Switch",
        techGroup: "Network",
        serialNumber: "SN-999-ABC",
        vendorName: "Cisco",
        partNumber: "C9300",
        installationLocation: "Rack A1",
        warrantyStartAt: "2026-01-01",
        warrantyEndAt: "2028-12-31",
        supportProjectId: 10,
        status: "Operating",
      });
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(hook.formError).toBeUndefined();
    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        assetCode: "AST-999",
        serialNumber: "SN-999-ABC",
        supportProjectId: undefined,
      }),
      undefined
    );
  });

  it("saves DateField values as ISO dates", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.setDraft({
        assetCode: "AST-DISPLAY-DATE",
        assetName: "Thiết bị định dạng ngày",
        assetType: "Switch",
        techGroup: "Network",
        serialNumber: "SN-DISPLAY-DATE",
        vendorName: "Cisco",
        partNumber: "PN-DISPLAY-DATE",
        installationLocation: "",
        warrantyStartAt: "14/08/2026",
        warrantyEndAt: "30/08/2026",
        supportProjectId: 10,
        status: "Operating",
      });
    });

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        warrantyStartAt: expect.any(Date),
        warrantyEndAt: expect.any(Date),
      }),
      undefined,
    );

    const savedDraft = onSaveMock.mock.calls[0][0];
    expect(savedDraft.warrantyStartAt.toISOString()).toBe("2026-08-14T00:00:00.000Z");
    expect(savedDraft.warrantyEndAt.toISOString()).toBe("2026-08-30T00:00:00.000Z");
  });

  it("keeps Customer context for guided creation and notifies the next Project step", async () => {
    let hook: any;
    const onCreated = jest.fn();
    create(<TestHook callback={(res) => (hook = res)} onCreated={onCreated} />);

    act(() => {
      hook.openAddModalForCustomer("KH-010");
      hook.setDraft((current: any) => ({
        ...current,
        assetCode: "AST-GUIDED",
        assetName: "Thiết bị hướng dẫn",
        assetType: "Switch",
        serialNumber: "SN-GUIDED",
        vendorName: "Cisco",
        partNumber: "PN-GUIDED",
      }));
    });

    expect(hook.creationContext.customerCode).toBe("KH-010");

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ supportProjectId: undefined }),
      undefined,
    );
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({}),
      { customerCode: "KH-010" },
    );
  });

  it("opens an in-app confirmation before changing an Operating device status", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);
    act(() => {
      hook.openEditModal({
        id: 41,
        assetCode: "AST-041",
        assetName: "Thiết bị 41",
        serialNumber: "SN-041",
        vendorName: "Cisco",
        partNumber: "PN-041",
        status: "Operating",
      });
      hook.setDraft((current: any) => ({ ...current, status: "Retired" }));
    });

    await act(async () => hook.handleSave());

    expect(hook.isConfirmationOpen).toBe(true);
    expect(onSaveMock).not.toHaveBeenCalled();

    act(() => hook.cancelConfirmation());
    expect(hook.isConfirmationOpen).toBe(false);

    await act(async () => hook.handleSave());
    await act(async () => hook.confirmSave());
    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "Retired" }),
      41,
    );
  });
});
