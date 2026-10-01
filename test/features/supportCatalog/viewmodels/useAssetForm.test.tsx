import { act, create } from "react-test-renderer";
import * as React from "react";
import { useAssetForm } from "../../../../src/features/supportCatalog/viewmodels/useAssetForm";

describe("useAssetForm - Unit Tests", () => {
  let onSaveMock: jest.Mock;

  beforeEach(() => {
    onSaveMock = jest.fn().mockResolvedValue({});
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

  it("does not preload relation dates into the device editing draft", () => {
    let hook: any;
    create(<TestHook callback={result => (hook = result)} />);
    act(() => hook.openEditModal({ id: 1, assetCode: "D1", warrantyStartAt: new Date("2026-01-01"), warrantyEndAt: new Date("2027-01-01") }));
    expect(hook.draft.warrantyStartAt).toBeUndefined();
    expect(hook.draft.warrantyEndAt).toBeUndefined();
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
