import { act, create } from "react-test-renderer";
import * as React from "react";
import { useAssetForm } from "../../../../src/features/supportCatalog/viewmodels/useAssetForm";

describe("useAssetForm - Unit Tests", () => {
  let onSaveMock: jest.Mock;

  beforeEach(() => {
    onSaveMock = jest.fn().mockResolvedValue({});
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
