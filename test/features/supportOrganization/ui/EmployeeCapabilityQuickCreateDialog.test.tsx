import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

jest.mock("@core/ui", () => {
  const React = require("react");
  return {
    SidePanel: (props: any) => React.createElement("side-panel", props, props.children),
  };
});

jest.mock("@core/ui/page/PageState", () => {
  const React = require("react");
  return {
    PageState: (props: any) => React.createElement("page-state", props),
  };
});

jest.mock("@features/supportOrganization/ui/components/EmployeeCapabilityFormDialog", () => {
  const React = require("react");
  return {
    EmployeeCapabilityFormDialog: (props: any) =>
      React.createElement("employee-capability-form-dialog", props),
  };
});

import { EmployeeCapabilityQuickCreateDialog } from "@features/supportOrganization/ui/components/EmployeeCapabilityQuickCreateDialog";
import type {
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "@features/supportOrganization/domain/models/EmployeeCapability";

const snapshot: IEmployeeCapabilitySnapshot = {
  capabilities: [],
  employees: [{ id: 12, title: "Nguyễn Văn An", isActive: true }],
  domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
  specializations: [{
    id: 22,
    code: "NETWORK-ROUTING",
    title: "Định tuyến mạng",
    domainId: 3,
    isActive: true,
  }],
  projects: [],
};

const draft: IEmployeeCapabilityDraft = {
  employeeId: 12,
  specializationId: 22,
  region: "Miền Bắc",
  maxSupportLevel: "L1",
  capabilityRole: "Engineer",
  effectiveFrom: "2026-09-04T00:00:00.000Z",
  isActive: true,
};

const renderDialog = async (
  service: any,
  overrides: Partial<React.ComponentProps<typeof EmployeeCapabilityQuickCreateDialog>> = {},
): Promise<ReactTestRenderer> => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <EmployeeCapabilityQuickCreateDialog
        isOpen
        service={service}
        initialValues={{
          specializationIds: [22],
          region: "Miền Bắc",
        }}
        onDismiss={jest.fn()}
        onCreated={jest.fn()}
        {...overrides}
      />,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
  return renderer;
};

describe("EmployeeCapabilityQuickCreateDialog", () => {
  it("loads the snapshot and forwards team-context initial values", async () => {
    const initialValues = { specializationIds: [22], region: "Miền Bắc" as const };
    const renderer = await renderDialog(
      { getSnapshot: jest.fn().mockResolvedValue(snapshot) },
      { initialValues },
    );

    const form = renderer.root.findByType("employee-capability-form-dialog" as any);
    expect(form.props.snapshot).toBe(snapshot);
    expect(form.props.initialValues).toBe(initialValues);
  });

  it("notifies the team flow only after capability creation succeeds", async () => {
    const onCreated = jest.fn().mockResolvedValue(undefined);
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      create: jest.fn().mockResolvedValue({ id: 1 }),
    };
    const renderer = await renderDialog(service, { onCreated });
    const form = renderer.root.findByType("employee-capability-form-dialog" as any);

    let saved = false;
    await act(async () => {
      saved = await form.props.onSave(draft);
    });

    expect(saved).toBe(true);
    expect(service.create).toHaveBeenCalledWith(draft);
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it("keeps the capability form open and membership untouched when create fails", async () => {
    const onCreated = jest.fn();
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      create: jest.fn().mockRejectedValue(new Error("Trùng năng lực")),
    };
    const renderer = await renderDialog(service, { onCreated });
    const form = renderer.root.findByType("employee-capability-form-dialog" as any);

    let saved = true;
    await act(async () => {
      saved = await form.props.onSave(draft);
    });

    expect(saved).toBe(false);
    expect(onCreated).not.toHaveBeenCalled();
    expect(renderer.root.findByType("employee-capability-form-dialog" as any)).toBeTruthy();
  });

  it("still asks the team flow to refresh after create succeeds but local reload fails", async () => {
    const onCreated = jest.fn().mockResolvedValue(undefined);
    const service = {
      getSnapshot: jest.fn()
        .mockResolvedValueOnce(snapshot)
        .mockRejectedValueOnce(new Error("Mất kết nối")),
      create: jest.fn().mockResolvedValue({ id: 1 }),
    };
    const renderer = await renderDialog(service, { onCreated });
    const form = renderer.root.findByType("employee-capability-form-dialog" as any);

    await act(async () => {
      await form.props.onSave(draft);
    });

    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it("shows an initial-load error with retry inside the open panel", async () => {
    const service = {
      getSnapshot: jest.fn()
        .mockRejectedValueOnce(new Error("Không thể tải dữ liệu"))
        .mockResolvedValueOnce(snapshot),
    };
    const renderer = await renderDialog(service);
    const state = renderer.root.findByType("page-state" as any);

    expect(state.props.kind).toBe("error");
    expect(state.props.action.label).toBe("Thử lại");

    await act(async () => {
      state.props.action.onClick();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(service.getSnapshot).toHaveBeenCalledTimes(2);
    expect(renderer.root.findByType("employee-capability-form-dialog" as any)).toBeTruthy();
  });
});
