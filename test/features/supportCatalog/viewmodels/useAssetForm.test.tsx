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

    expect(hook.formError).toBe("Ngày bảo hành không hợp lệ. Vui lòng nhập theo định dạng ngày/tháng/năm.");
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  function TestHook({ callback }: { callback: (hookResult: any) => void }): JSX.Element | null {
    const result = useAssetForm(onSaveMock);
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
        supportProjectId: 10,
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

  it("locks the selected Project for guided creation", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.openAddModalForProject({ id: 42, code: "DA-042", isActive: false });
      hook.setDraft((current: any) => ({
        ...current,
        assetCode: "AST-GUIDED",
        assetName: "Thiết bị hướng dẫn",
        assetType: "Switch",
        serialNumber: "SN-GUIDED",
        vendorName: "Cisco",
        partNumber: "PN-GUIDED",
        supportProjectId: 999,
      }));
    });

    expect(hook.creationContext.projectCode).toBe("DA-042");

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ supportProjectId: 42 }),
      undefined,
    );
  });
});
