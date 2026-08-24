import { act, create } from "react-test-renderer";
import * as React from "react";
import { EMPTY_DRAFT, useProjectForm } from "../../../../src/features/supportCatalog/viewmodels/useProjectForm";
import { parseDateFilter, formatDateDisplay } from "../../../../src/features/supportCatalog/helpers/utils";

describe("useProjectForm - Unit Tests", () => {
  let onSaveMock: jest.Mock;

  beforeEach(() => {
    onSaveMock = jest.fn().mockResolvedValue({});
  });

  function TestHook({ callback }: { callback: (hookResult: any) => void }): JSX.Element | null {
    const result = useProjectForm(
      onSaveMock,
      parseDateFilter,
      formatDateDisplay,
      [],
      [],
      [],
      [{ id: 10, code: "CUST-10", name: "VNPT" }],
      jest.fn(),
      jest.fn(),
      jest.fn(),
      {}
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
        isActive: true,
      }),
      undefined
    );
  });

  it("locks the selected Customer for guided creation", async () => {
    let hook: any;
    create(<TestHook callback={(res) => (hook = res)} />);

    act(() => {
      hook.openAddModalForCustomer({
        id: 10,
        code: "KH-010",
        name: "Khách hàng Mười",
        isActive: true,
      });
      hook.setDraft((current: any) => ({
        ...current,
        code: "PRJ-GUIDED",
        projectName: "Dự án hướng dẫn",
        customerName: "999",
        owningRegion: "North",
        customerServiceStartAt: "01/10/2026",
        customerServiceEndAt: "31/12/2026",
      }));
    });

    expect(hook.creationContext.customerCode).toBe("KH-010");

    await act(async () => {
      await hook.handleSave();
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({ customerName: "10" }),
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
      });
    });

    expect(hook.draft.slaDefinitionId).toBe("7");
  });
});
