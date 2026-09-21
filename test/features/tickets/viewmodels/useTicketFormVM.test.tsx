import * as React from "react";
import { act, create } from "react-test-renderer";
import { useTicketFormVM } from "@features/tickets/viewmodels/useTicketFormVM";

const customers = [{ id: 1, code: "CUST-01", label: "Customer 01", email: "support@customer01.vn" }];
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
  it("uses the selected project's customer support end date", () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: [
          { ...projects[0], serviceEndDate: "2028-03-11" },
          { ...projects[1], serviceEndDate: "2029-04-12" },
        ],
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    expect(vm.resolution.customerSupportEndAt).toBe("2028-03-11");
    act(() => vm.handleScopeChange("supportProjectId", 11));
    expect(vm.resolution.customerSupportEndAt).toBe("2029-04-12");
  });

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

  it("suggests the selected Customer email while it remains system-managed", () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: {
          ...validInitialValues,
          requesterEmail: "",
          customerId: undefined,
          supportProjectId: undefined,
          projectId: undefined,
        },
        supportCustomers: [
          ...customers,
          { id: 2, code: "CUST-02", label: "Customer 02", email: "support@customer02.vn" },
        ],
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);

    act(() => vm.initiateSubmit());
    expect(vm.errors.requesterEmail).toBeDefined();

    act(() => vm.handleScopeChange("customerId", 1));
    expect(vm.values.requesterEmail).toBe("support@customer01.vn");
    expect(vm.errors.requesterEmail).toBeUndefined();

    act(() => vm.handleScopeChange("customerId", 2));
    expect(vm.values.requesterEmail).toBe("support@customer02.vn");

    act(() => vm.handleScopeChange("customerId", undefined));
    expect(vm.values.requesterEmail).toBe("");
  });

  it("does not replace a requester email supplied by intake or edited by the user", () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, requesterEmail: "sender@external.vn", customerId: undefined },
        supportCustomers: [
          ...customers,
          { id: 2, code: "CUST-02", label: "Customer 02", email: "support@customer02.vn" },
        ],
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);

    act(() => vm.handleScopeChange("customerId", 1));
    expect(vm.values.requesterEmail).toBe("sender@external.vn");

    act(() => vm.updateField("requesterEmail", "contact@customer.vn"));
    act(() => vm.handleScopeChange("customerId", 2));
    expect(vm.values.requesterEmail).toBe("contact@customer.vn");

    act(() => vm.handleScopeChange("customerId", undefined));
    expect(vm.values.requesterEmail).toBe("contact@customer.vn");
  });

  it.each(["Software", "Service Request"])("opens confirmation for %s without a serial after Project SLA resolves", async (ticketType) => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01", responseMinutes: 30 });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, ticketType, serial: "" },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => vm.initiateSubmit());

    expect(resolveSlaConfiguration).toHaveBeenCalledWith(10, 1);
    expect(vm.errors.serial).toBeUndefined();
    expect(vm.isConfirmDialogOpen).toBe(true);
    expect(vm.confirmSummary.ticketTypeLabel).toBe(ticketType === "Software" ? "Phần mềm" : "Dịch vụ");
    expect(vm.confirmSummary.requesterEmail).toBe(validInitialValues.requesterEmail);
    expect(vm.confirmSummary.slaName).toBe("SLA-01");
    expect(vm.confirmSummary.firstResponseTarget).toBe("30 phút");
  });

  it.each(["Software", "Service Request"])("does not open confirmation for %s with an unverified serial", async (ticketType) => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01", responseMinutes: 30 });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, ticketType, serial: "SN-UNVERIFIED" },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => vm.initiateSubmit());

    expect(vm.isConfirmDialogOpen).toBe(false);
    expect(vm.submitError).toBe("Vui lòng kiểm tra số sê-ri trước khi tạo Ticket.");
  });

  it("updates the serial requirement without clearing manual scope when the ticket type changes", () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, ticketType: "Software", serial: "" },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.updateField("ticketType", "Incident"));
    expect(vm.values).toEqual(expect.objectContaining({
      ticketType: "Incident",
      customerId: 1,
      supportProjectId: 10,
      severityId: 1,
    }));
    act(() => vm.initiateSubmit());
    expect(vm.errors.serial).toBe("Vui lòng nhập số sê-ri thiết bị.");

    act(() => vm.updateField("ticketType", "Service Request"));
    expect(vm.values).toEqual(expect.objectContaining({
      ticketType: "Service Request",
      customerId: 1,
      supportProjectId: 10,
      severityId: 1,
    }));
  });

  it.each(["Software", "Service Request"])("still checks an entered serial for %s", async (ticketType) => {
    const resolveSerial = jest.fn().mockResolvedValue({
      customerId: 1,
      projectId: 10,
      serialNumber: "SN-FOUND",
      device: { id: 901, label: "Router", serial: "SN-FOUND", supportProjectId: 10 },
      projects: [projects[0]],
    });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, ticketType, serial: "" },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSerial,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.handleScopeChange("serial", "SN-FOUND"));
    await act(async () => { await vm.checkSerial(); });

    expect(resolveSerial).toHaveBeenCalledWith("SN-FOUND");
    expect(vm.serialLookupStatus).toBe("found");
    expect(vm.values).toEqual(expect.objectContaining({
      ticketType,
      serial: "SN-FOUND",
      customerId: 1,
      supportProjectId: 10,
      deviceId: 901,
      scopeResolutionState: "Matched",
    }));
  });

  it.each(["Software", "Service Request"])("keeps a %s with an unknown serial OutOfScope and uses the OutOfScope SLA", async (ticketType) => {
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
          ticketType,
          customerId: undefined,
          supportProjectId: undefined,
          projectId: undefined,
          deviceId: undefined,
          severityId: undefined,
          serial: "",
        },
        resolveSerial: jest.fn().mockResolvedValue(undefined),
        resolveOutOfScopeSla,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.handleScopeChange("serial", "SN-MISSING"));
    await act(async () => { await vm.checkSerial(); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(vm.serialLookupStatus).toBe("notFound");
    expect(vm.values).toEqual(expect.objectContaining({
      ticketType,
      serial: "SN-MISSING",
      scopeStatus: "OutOfScope",
      scopeResolutionState: "OutOfScope",
      customerId: undefined,
      supportProjectId: undefined,
      deviceId: undefined,
    }));
    expect(resolveOutOfScopeSla).toHaveBeenCalled();
  });

  it("blocks an optional ticket while its entered serial is still being checked", async () => {
    let resolveSerial!: (value: undefined) => void;
    const lookupPromise = new Promise<undefined>((resolve) => { resolveSerial = resolve; });
    const resolveSerialMock = jest.fn().mockReturnValue(lookupPromise);
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, ticketType: "Software", serial: "" },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSerial: resolveSerialMock,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.handleScopeChange("serial", "SN-CHECKING"));
    let check!: Promise<void>;
    await act(async () => {
      check = vm.checkSerial();
      await Promise.resolve();
    });
    expect(vm.serialLookupStatus).toBe("checking");

    act(() => vm.updateField("severityId", 1));
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(false);
    expect(vm.submitError).toBe("Đang kiểm tra số sê-ri. Vui lòng chờ kết quả.");

    await act(async () => {
      resolveSerial(undefined);
      await check;
    });
  });

  it("keeps an optional ticket blocked when entered serial lookup fails", async () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: { ...validInitialValues, ticketType: "Service Request", serial: "" },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSerial: jest.fn().mockRejectedValue(new Error("catalog unavailable")),
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.handleScopeChange("serial", "SN-ERROR"));
    await act(async () => { await vm.checkSerial(); });

    expect(vm.serialLookupStatus).toBe("error");
    expect(vm.serialLookupMessage).toBe("Không thể tra cứu số sê-ri do dữ liệu liên kết chưa hợp lệ. Vui lòng thử lại; nếu lỗi tiếp diễn, liên hệ quản trị viên.");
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

  it("exposes routing connection status and supports retryRouting", async () => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    const resolveRoutingRecommendation = jest.fn().mockResolvedValue({
      suggestedTeam: {
        teamId: 7,
        teamCode: "TEAM-07",
        teamName: "Đội Kỹ thuật",
        totalScore: 100,
        highestPriority: 10,
        matchReasons: ["Khớp Dự án: PRJ-01"],
      },
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: false,
    });

    const onSubmit = jest.fn();

    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      });

      expect(resolveRoutingRecommendation).toHaveBeenCalledTimes(1);
      expect(vm.resolution.hasRoutingConnection).toBe(true);
      expect(vm.resolution.recommendedTeam).toBe("Đội Kỹ thuật (TEAM-07)");

      await act(async () => {
        vm.retryRouting();
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      });

      expect(resolveRoutingRecommendation).toHaveBeenCalledTimes(2);
    } finally {
      renderer.unmount();
    }
  });

  it("exposes SLA loading and pending routing presentation while SLA is resolving", async () => {
    const resolveSlaConfiguration = jest.fn().mockReturnValue(new Promise(() => undefined));
    const resolveRoutingRecommendation = jest.fn().mockResolvedValue(undefined);
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => { await Promise.resolve(); });

      expect(vm.resolution.isResolvingSla).toBe(true);
      expect(vm.resolution.hasEnoughData).toBe(false);
      expect(vm.resolution.routingPresentation?.state).toBe("loading");
      expect(vm.resolution.routingPresentation?.statusBadgeText).toBe("Đang kiểm tra SLA...");
    } finally {
      renderer.unmount();
    }
  });

  it("exposes SLA error in resolution even when hasEnoughData is false", async () => {
    const resolveSlaConfiguration = jest.fn().mockRejectedValue(new Error("Lỗi mạng SLA"));
    const resolveRoutingRecommendation = jest.fn().mockResolvedValue(undefined);
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      });

      expect(vm.resolution.slaResolutionError).toBe("Lỗi mạng SLA");
      expect(vm.resolution.hasEnoughData).toBe(false);
      expect(vm.resolution.routingPresentation?.state).toBe("error");
      expect(vm.resolution.routingPresentation?.statusBadgeText).toBe("Lỗi cấu hình SLA");
    } finally {
      renderer.unmount();
    }
  });

  it("generates accurate missing-input prompt naming only missing Project", async () => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    const resolveRoutingRecommendation = jest.fn().mockResolvedValue(undefined);
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: {
          ...validInitialValues,
          supportProjectId: undefined,
          projectId: undefined,
        },
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => { await Promise.resolve(); });

      expect(vm.resolution.routingPresentation?.state).toBe("missing-input");
      expect(vm.resolution.routingPresentation?.missingFields).toEqual(["Dự án"]);
      expect(vm.resolution.routingPresentation?.explanation).toContain("Vui lòng chọn: Dự án để hệ thống xác định nhóm hỗ trợ đề xuất.");
    } finally {
      renderer.unmount();
    }
  });

  it("identifies missing catalog code as missing prerequisite and does not call resolver", async () => {
    const resolveRoutingRecommendation = jest.fn();
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    const onSubmit = jest.fn();
    const projectsWithoutCode = [
      { id: 10, customerId: 1, label: "Project Without Code", isActive: true },
    ];
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projectsWithoutCode as any,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      });

      expect(resolveRoutingRecommendation).not.toHaveBeenCalled();
      expect(vm.resolution.routingPresentation?.state).toBe("missing-input");
      expect(vm.resolution.routingPresentation?.statusBadgeText).toBe("Thiếu mã danh mục điều phối");
      expect(vm.resolution.routingPresentation?.missingFields).toEqual(["Dự án"]);
    } finally {
      renderer.unmount();
    }
  });

  it("keeps loading state while routing recommendation is resolving with ready prerequisites", async () => {
    const resolveRoutingRecommendation = jest.fn().mockReturnValue(new Promise(() => undefined));
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      });

      expect(vm.resolution.isResolvingRouting).toBe(true);
      expect(vm.resolution.routingPresentation?.state).toBe("loading");
      expect(vm.resolution.routingPresentation?.statusBadgeText).toBe("Đang tính gợi ý ADM...");
    } finally {
      renderer.unmount();
    }
  });

  it("retains manual dispatch with real custom conflictReason", async () => {
    const customReason = "Nhóm chuyên trách ngoài ca trực. Điều phối viên cần chỉ định thủ công.";
    const resolveRoutingRecommendation = jest.fn().mockResolvedValue({
      suggestedTeam: {
        teamId: 5,
        teamCode: "TEAM-ONCALL",
        teamName: "Đội Trực Ca",
        totalScore: 70,
        highestPriority: 10,
        matchReasons: ["Khớp Ngoài giờ"],
      },
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: true,
      conflictReason: customReason,
    });
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      });

      expect(vm.resolution.routingPresentation?.state).toBe("manual");
      expect(vm.resolution.routingPresentation?.explanation).toBe(customReason);
      expect(vm.resolution.routingPresentation?.statusBadgeText).toBe("Đội Trực Ca (TEAM-ONCALL)");
    } finally {
      renderer.unmount();
    }
  });

  it("caps candidates to first 3 in ADM order and does not pick a winner during conflict", async () => {
    const candidates = [
      { teamId: 1, teamCode: "C1", teamName: "Đội 1", totalScore: 80, highestPriority: 10, matchReasons: ["Khớp 1"] },
      { teamId: 2, teamCode: "C2", teamName: "Đội 2", totalScore: 80, highestPriority: 10, matchReasons: ["Khớp 2"] },
      { teamId: 3, teamCode: "C3", teamName: "Đội 3", totalScore: 70, highestPriority: 20, matchReasons: ["Khớp 3"] },
      { teamId: 4, teamCode: "C4", teamName: "Đội 4", totalScore: 60, highestPriority: 30, matchReasons: ["Khớp 4"] },
    ];
    const resolveRoutingRecommendation = jest.fn().mockResolvedValue({
      rankedTeams: candidates,
      isConflict: true,
      requiresManualDispatch: true,
      conflictReason: "Xung đột đồng hạng giữa Đội 1 và Đội 2.",
    });
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      await act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      });

      const pres = vm.resolution.routingPresentation;
      expect(pres?.state).toBe("conflict");
      expect(pres?.candidates).toHaveLength(3);
      expect(pres?.candidates[0].teamCode).toBe("C1");
      expect(pres?.candidates[1].teamCode).toBe("C2");
      expect(pres?.candidates[2].teamCode).toBe("C3");
      expect(pres?.candidates[0].isRecommended).toBe(false);
      expect(pres?.candidates[1].isRecommended).toBe(false);
      expect(pres?.candidates[2].isRecommended).toBe(false);
    } finally {
      renderer.unmount();
    }
  });

  it("does not mark scope as InScope or project as inactive when scope is incomplete", () => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({ policyCode: "SLA-01" });
    const resolveRoutingRecommendation = jest.fn().mockResolvedValue(undefined);
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: {
          ...validInitialValues,
          customerId: 1,
          supportProjectId: undefined,
          projectId: undefined,
          scopeStatus: undefined,
        },
        supportCustomers: customers,
        supportProjects: [{ id: 10, customerId: 1, code: "PRJ-01", label: "Project 01", isActive: false }],
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    const renderer = create(<Harness />);
    try {
      expect(vm.values.scopeStatus).toBeUndefined();
      expect(vm.resolution.hasEnoughData).toBe(false);
      expect(vm.resolution.routingPresentation?.state).toBe("missing-input");
      expect(vm.resolution.routingPresentation?.missingFields).toEqual(["Dự án"]);
    } finally {
      renderer.unmount();
    }
  });
});
