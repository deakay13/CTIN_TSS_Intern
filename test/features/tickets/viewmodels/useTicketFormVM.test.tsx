import * as React from "react";
import { act, create } from "react-test-renderer";
import { useTicketFormVM } from "@features/tickets/viewmodels/useTicketFormVM";

const customers = [{ id: 1, code: "CUST-01", label: "Customer 01" }];
const projects = [
  { id: 10, customerId: 1, code: "PRJ-01", label: "Project 01", isActive: true },
  { id: 11, customerId: 1, code: "PRJ-02", label: "Project 02", isActive: true },
];
const severities = [{ id: 1, code: "HIGH", label: "High" }];

const validInitialValues = {
  summary: "Issue",
  description: "Description",
  requesterEmail: "user@ctin.vn",
  source: "Portal" as const,
  ticketType: "Incident",
  customerId: 1,
  supportProjectId: 10,
  severityId: 1,
  priority: "P2",
  serial: "",
};

describe("useTicketFormVM create classification", () => {
  it("maps Customer and Device, then requires a Project choice when SN links to multiple Projects", async () => {
    const serialProjects = [
      { id: 10, customerId: 1, code: "PRJ-01", label: "Project 01", isActive: true },
      { id: 11, customerId: 2, code: "PRJ-02", label: "Project 02", isActive: true },
    ];
    const onSerialResolved = jest.fn();
    const resolveSerial = jest.fn().mockResolvedValue({
      customerId: 1,
      projectId: 10,
      serialNumber: "SN-901",
      device: { id: 901, label: "Router trung tâm", serial: "SN-901", supportProjectId: 10 },
      projects: serialProjects,
    });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, customerId: undefined, supportProjectId: undefined, serial: "SN-901" },
        supportCustomers: [...customers, { id: 2, code: "CUST-02", label: "Customer 02" }],
        supportProjects: serialProjects,
        resolveSerial,
        onSerialResolved,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await vm.checkSerial(); });

    expect(resolveSerial).toHaveBeenCalledWith("SN-901");
    expect(vm.values).toEqual(expect.objectContaining({
      customerId: 1,
      supportProjectId: undefined,
      projectId: undefined,
      deviceId: 901,
      serial: "SN-901",
      scopeStatus: "NeedsReview",
    }));
    expect(vm.serialLookupStatus).toBe("found");
    expect(vm.serialProjectIds).toEqual([10, 11]);
    expect(vm.serialLookupMessage).toContain("2 dự án liên kết");
    expect(onSerialResolved).toHaveBeenCalledWith(expect.objectContaining({ customerId: 1, projectId: 10 }));

    act(() => vm.handleScopeChange("supportProjectId", 11));
    expect(vm.values).toEqual(expect.objectContaining({
      customerId: 2,
      supportProjectId: 11,
      deviceId: 901,
      serial: "SN-901",
      scopeStatus: "InScope",
    }));
  });

  it("opens manual scope entry when the serial lookup has no match", async () => {
    const onSerialResolved = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, deviceId: 901, serial: "UNKNOWN-SN" },
        resolveSerial: jest.fn().mockResolvedValue(undefined),
        onSerialResolved,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await vm.checkSerial(); });

    expect(vm.serialLookupStatus).toBe("notFound");
    expect(vm.values).toEqual(expect.objectContaining({ serial: "UNKNOWN-SN" }));
    expect(vm.values.customerId).toBeUndefined();
    expect(vm.values.supportProjectId).toBeUndefined();
    expect(vm.values.deviceId).toBeUndefined();
    expect(onSerialResolved).toHaveBeenCalledWith(undefined);
  });

  it("clears an OutOfScope serial and invalidates a lookup that is still in flight", async () => {
    let resolveLookup!: (value: undefined) => void;
    const resolveSerial = jest.fn().mockReturnValue(new Promise<undefined>((resolve) => {
      resolveLookup = resolve;
    }));
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, serial: "TOC-OUT-003" },
        resolveSerial,
        onSerialResolved: jest.fn(),
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    let lookup!: Promise<void>;
    await act(async () => {
      lookup = vm.checkSerial();
      await Promise.resolve();
    });
    expect(vm.serialLookupStatus).toBe("checking");

    act(() => vm.handleScopeChange("serial", ""));
    expect(vm.values).toEqual(expect.objectContaining({
      serial: "",
      customerId: undefined,
      supportProjectId: undefined,
      projectId: undefined,
      deviceId: undefined,
      scopeStatus: undefined,
      scopeResolutionState: undefined,
    }));
    expect(vm.serialLookupStatus).toBe("idle");
    expect(vm.serialLookupMessage).toBeUndefined();
    expect(vm.serialProjectIds).toEqual([]);

    await act(async () => {
      resolveLookup(undefined);
      await lookup;
    });
    expect(vm.values.serial).toBe("");
    expect(vm.serialLookupStatus).toBe("idle");
  });

  it("keeps Customer and Project when the manual flow selects a device", () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, serial: "" },
        supportCustomers: customers,
        supportProjects: projects,
        supportDevices: [{ id: 901, label: "Router", serial: "SN-901", supportProjectId: 10 }],
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.handleDeviceSelected({
      id: 901,
      label: "Router",
      serial: "SN-901",
      supportProjectId: 10,
    }));

    expect(vm.values).toEqual(expect.objectContaining({
      customerId: 1,
      supportProjectId: 10,
      projectId: 10,
      deviceId: 901,
      serial: "SN-901",
      scopeStatus: "InScope",
    }));
    expect(vm.serialLookupStatus).toBe("found");
  });

  it("preserves classification values supplied by an upstream intake source", () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);

    expect(vm.values).toEqual(expect.objectContaining({
      severityId: 1,
      priority: "P2",
      ticketType: "Incident",
    }));
  });

  it("uses the Project default SLA Severity when coverage falls back from mappings", async () => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-DEFAULT" });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        preferredSeverityId: 3,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: [{ id: 3, code: "MEDIUM", label: "Medium" }],
        resolveSlaConfiguration,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(vm.values.severityId).toBe(3);
    expect(resolveSlaConfiguration).toHaveBeenLastCalledWith(10, 3);
  });

  it("resolves SLA before opening the confirmation dialog", async () => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01", responseMinutes: 30 });
    const resolveSerial = jest.fn().mockResolvedValue({
      customerId: 1,
      projectId: 10,
      serialNumber: "SN-901",
      device: { id: 901, label: "Router", serial: "SN-901", supportProjectId: 10 },
      projects: [{ id: 10, customerId: 1, code: "PRJ-01", label: "Project 01", isActive: true }],
    });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, serial: "SN-901", scopeStatus: "InScope" },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        preferredSeverityId: 1,
        resolveSlaConfiguration,
        resolveSerial,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await vm.checkSerial(); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    act(() => vm.initiateSubmit());

    expect(resolveSlaConfiguration).toHaveBeenCalledWith(10, 1);
    expect(vm.isConfirmDialogOpen).toBe(true);
  });

  it("marks an unknown serial OutOfScope and resolves the OutOfScope SLA without extra scope fields", async () => {
    const resolveOutOfScopeSla = jest.fn().mockResolvedValue({
      policyCode: "Out of scope",
      responseMinutes: 500,
      resolutionMinutes: 720000,
      severityId: 15,
    });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: {
          ...validInitialValues,
          customerId: undefined,
          supportProjectId: undefined,
          projectId: undefined,
          deviceId: undefined,
          severityId: undefined,
          serial: "UNKNOWN-SN",
        },
        resolveSerial: jest.fn().mockResolvedValue(undefined),
        resolveOutOfScopeSla,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await vm.checkSerial(); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(vm.serialLookupStatus).toBe("notFound");
    expect(vm.values).toEqual(expect.objectContaining({
      serial: "UNKNOWN-SN",
      scopeStatus: "OutOfScope",
      customerId: undefined,
      supportProjectId: undefined,
      projectId: undefined,
      deviceId: undefined,
      severityId: 15,
    }));
    expect(resolveOutOfScopeSla).toHaveBeenCalled();
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(true);
  });

  it("allows an existing Customer to be selected after an unknown serial without changing the OutOfScope state", async () => {
    const resolveOutOfScopeSla = jest.fn().mockResolvedValue({
      policyCode: "Out of scope",
      responseMinutes: 500,
      resolutionMinutes: 720000,
      severityId: 15,
    });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: {
          ...validInitialValues,
          customerId: undefined,
          supportProjectId: undefined,
          projectId: undefined,
          deviceId: undefined,
          severityId: undefined,
          serial: "UNKNOWN-SN-CUSTOMER",
        },
        supportCustomers: customers,
        resolveSerial: jest.fn().mockResolvedValue(undefined),
        resolveOutOfScopeSla,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await vm.checkSerial(); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    act(() => vm.handleScopeChange("customerId", 1));

    expect(vm.values).toEqual(expect.objectContaining({
      customerId: 1,
      serial: "UNKNOWN-SN-CUSTOMER",
      scopeStatus: "OutOfScope",
      scopeResolutionState: "OutOfScope",
      supportProjectId: undefined,
      projectId: undefined,
      deviceId: undefined,
    }));
    expect(vm.resolution.customerName).toBe("Customer 01");
    expect(vm.resolution.hasEnoughData).toBe(true);
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(true);
  });

  it("submits intake, scope, and classification together", async () => {
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        onSubmit,
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await vm.confirmAndSubmit(); });

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      customerId: 1,
      supportProjectId: 10,
      severityId: 1,
      priority: "P2",
      ticketType: "Incident",
    }));
  });

  it("clears Severity until the new Project SLA coverage supplies it", async () => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await Promise.resolve(); });
    act(() => vm.handleScopeChange("supportProjectId", 11));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(vm.values.severityId).toBeUndefined();
    expect(resolveSlaConfiguration).not.toHaveBeenCalledWith(11, 1);
  });
});
