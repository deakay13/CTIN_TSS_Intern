import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import {
  useTicketFormVM,
  type IUseTicketFormVMOptions,
  type ITicketFormValues,
} from "@features/tickets/viewmodels/useTicketFormVM";
import type { ITicketSerialResolution } from "@features/tickets/adapters/TicketUiAdapters";

const projects = [{ id: 10, customerId: 1, code: "PRJ-01", label: "Dự án 01", isActive: true }];
const initialValues: ITicketFormValues = {
  summary: "Yêu cầu từ Intake",
  description: "Thiết bị mất kết nối",
  requesterEmail: "requester@ctin.vn",
  source: "Email",
  ticketType: "Incident",
  priority: "P2",
  severityId: 1,
  serial: "SN-901",
  customerId: 1,
  supportProjectId: 10,
  deviceId: 901,
};
const resolvedSerial: ITicketSerialResolution = {
  customerId: 1,
  projectId: 10,
  serialNumber: "SN-901",
  device: { id: 901, label: "Router", serial: "SN-901", supportProjectId: 10 },
  projects,
};

describe("useTicketFormVM prefilled serial", () => {
  let renderer: ReactTestRenderer | undefined;
  let vm: ReturnType<typeof useTicketFormVM>;

  const mount = async (overrides: Partial<IUseTicketFormVMOptions> = {}): Promise<void> => {
    const options: IUseTicketFormVMOptions = {
      initialValues,
      supportCustomers: [{ id: 1, code: "CUST-01", label: "Khách hàng 01" }],
      supportProjects: projects,
      severityOptions: [{ id: 1, code: "HIGH", label: "Cao" }],
      preferredSeverityId: 1,
      resolveSlaConfiguration: jest.fn().mockResolvedValue({ policyCode: "SLA-01" }),
      resolveSerial: jest.fn().mockResolvedValue(resolvedSerial),
      onSubmit: jest.fn(),
      ...overrides,
    };
    const Harness: React.FC = () => {
      vm = useTicketFormVM(options);
      return null;
    };
    await act(async () => { renderer = create(<Harness />); });
  };

  afterEach(() => {
    act(() => { renderer?.unmount(); });
    renderer = undefined;
    jest.restoreAllMocks();
  });

  it("validates intake prefill automatically and submits without reselecting the serial", async () => {
    const resolveSerial = jest.fn().mockResolvedValue(resolvedSerial);
    const onSubmit = jest.fn();
    await mount({ resolveSerial, onSubmit });

    expect(resolveSerial).toHaveBeenCalledTimes(1);
    expect(resolveSerial).toHaveBeenCalledWith("SN-901");
    expect(vm.serialLookupStatus).toBe("found");
    expect(vm.values).toMatchObject({ ...initialValues, projectId: 10, scopeResolutionState: "Matched" });
    act(() => vm.initiateSubmit());
    expect(vm.submitError).toBeUndefined();
    expect(vm.isConfirmDialogOpen).toBe(true);
    await act(async () => { await vm.confirmAndSubmit(); });
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining(initialValues));

    act(() => vm.updateField("summary", "Nội dung đã sửa"));
    expect(resolveSerial).toHaveBeenCalledTimes(1);
  });

  it("keeps confirmation closed while the automatic lookup is pending", async () => {
    await mount({ resolveSerial: jest.fn().mockReturnValue(new Promise(() => undefined)) });
    expect(vm.serialLookupStatus).toBe("checking");
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(false);
    expect(vm.submitError).toContain("Đang kiểm tra số sê-ri");
  });

  it("does not trust prefilled IDs when lookup fails and allows a manual retry", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const resolveSerial = jest.fn().mockRejectedValueOnce(new Error("Lỗi kết nối"))
      .mockResolvedValue(resolvedSerial);
    await mount({ resolveSerial });

    expect(vm.serialLookupStatus).toBe("error");
    expect(vm.values.deviceId).toBeUndefined();
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(false);
    expect(vm.submitError).toContain("Chưa thể xác nhận số sê-ri");
    act(() => vm.updateField("summary", "Thử lại"));
    expect(resolveSerial).toHaveBeenCalledTimes(1);

    await act(async () => { await vm.checkSerial(); });
    expect(vm.serialLookupStatus).toBe("found");
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(true);
  });

  it("uses the existing OutOfScope flow when the prefilled serial has no match", async () => {
    await mount({
      resolveSerial: jest.fn().mockResolvedValue(undefined),
      resolveOutOfScopeSla: jest.fn().mockResolvedValue({ policyCode: "SLA-OOS", severityId: 1 }),
    });
    expect(vm.serialLookupStatus).toBe("notFound");
    expect(vm.values).toMatchObject({ serial: "SN-901", scopeResolutionState: "OutOfScope" });
    expect(vm.values.customerId).toBeUndefined();
    expect(vm.values.supportProjectId).toBeUndefined();
    expect(vm.values.deviceId).toBeUndefined();
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(true);
  });

  it("requires a project choice when the prefilled serial resolves to multiple projects", async () => {
    const linkedProjects = [...projects, { ...projects[0], id: 11, code: "PRJ-02", label: "Dự án 02" }];
    await mount({
      supportProjects: linkedProjects,
      resolveSerial: jest.fn().mockResolvedValue({ ...resolvedSerial, projects: linkedProjects }),
    });
    expect(vm.serialLookupStatus).toBe("found");
    expect(vm.values.scopeResolutionState).toBe("NeedsReview");
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(false);
    expect(vm.errors.supportProjectId).toBeDefined();

    await act(async () => { vm.handleScopeChange("supportProjectId", 11); });
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(true);
    expect(vm.values).toMatchObject({ supportProjectId: 11, serial: "SN-901", deviceId: 901 });
  });

  it("ignores the initial lookup response after the user changes the serial", async () => {
    let finishInitial!: (value: ITicketSerialResolution) => void;
    const resolveSerial = jest.fn().mockReturnValue(new Promise<ITicketSerialResolution>((resolve) => {
      finishInitial = resolve;
    }));
    const onSerialResolved = jest.fn();
    await mount({ resolveSerial, onSerialResolved });
    expect(vm.serialLookupStatus).toBe("checking");

    act(() => vm.handleScopeChange("serial", "SN-NEW"));
    await act(async () => { finishInitial(resolvedSerial); });
    expect(vm.values.serial).toBe("SN-NEW");
    expect(vm.values.deviceId).toBeUndefined();
    expect(vm.serialLookupStatus).toBe("idle");
    expect(resolveSerial).toHaveBeenCalledTimes(1);
    expect(onSerialResolved).not.toHaveBeenCalledWith(resolvedSerial);
  });

  it("does not start an automatic lookup for a form initially opened without a serial", async () => {
    const resolveSerial = jest.fn().mockResolvedValue(resolvedSerial);
    await mount({ initialValues: { ...initialValues, serial: "" }, resolveSerial });
    act(() => vm.handleScopeChange("serial", "SN-901"));
    expect(resolveSerial).not.toHaveBeenCalled();
    expect(vm.serialLookupStatus).toBe("idle");
    await act(async () => { await vm.checkSerial(); });
    expect(vm.serialLookupStatus).toBe("found");
  });

  it("ignores an automatic lookup response after the form is unmounted", async () => {
    let finishInitial!: (value: ITicketSerialResolution) => void;
    const onSerialResolved = jest.fn();
    await mount({
      onSerialResolved,
      resolveSerial: jest.fn().mockReturnValue(new Promise<ITicketSerialResolution>((resolve) => {
        finishInitial = resolve;
      })),
    });
    expect(vm.serialLookupStatus).toBe("checking");
    act(() => { renderer?.unmount(); });
    renderer = undefined;
    onSerialResolved.mockClear();
    await act(async () => { finishInitial(resolvedSerial); });
    expect(onSerialResolved).not.toHaveBeenCalled();
  });
});
