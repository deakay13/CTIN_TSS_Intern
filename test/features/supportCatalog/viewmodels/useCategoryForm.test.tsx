import { act, create } from "react-test-renderer";
import * as React from "react";
import { useCategoryForm } from "../../../../src/features/supportCatalog/viewmodels/useCategoryForm";

describe("useCategoryForm", () => {
  it("opens an in-app confirmation before deactivating a Customer", async () => {
    const onSave = jest.fn().mockResolvedValue({});
    let hook: any;
    create(<TestHook callback={(result) => { hook = result; }} onSave={onSave} />);

    act(() => {
      hook.openEditModal({
        id: 10,
        code: "KH-010",
        name: "Khách hàng Mười",
        region: "Toàn quốc",
        serviceGroup: "Bảo hành",
        isActive: true,
      });
      hook.setDraft((current: any) => ({ ...current, isActive: false }));
    });

    await act(async () => hook.handleSave());

    expect(hook.isConfirmationOpen).toBe(true);
    expect(onSave).not.toHaveBeenCalled();

    act(() => hook.cancelConfirmation());
    expect(hook.isConfirmationOpen).toBe(false);

    await act(async () => hook.handleSave());
    await act(async () => hook.confirmSave());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ code: "KH-010", isActive: false }),
      10,
    );
  });
});

function TestHook({ callback, onSave }: { callback: (result: any) => void; onSave: jest.Mock }): JSX.Element | null {
  callback(useCategoryForm(onSave, new Set()));
  return null;
}
