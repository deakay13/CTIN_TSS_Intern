import * as React from "react";
import { act, create } from "react-test-renderer";
import { readFileSync } from "fs";
import { join } from "path";

import { TicketForm } from "@features/tickets/components/TicketForm/TicketForm";
import { TicketConfirmDialog } from "@features/tickets/components/TicketForm/TicketConfirmDialog";
import type { TicketCatalogAdapter } from "@features/tickets/adapters/TicketUiAdapters";
import * as ModalModule from "@core/ui/Modal/Modal";

const mockToastError = jest.fn();

jest.mock("@core/ui/buttons", () => ({
  ActionButton: (props: { label?: string; onClick?: () => void }) =>
    React.createElement("action-button", { onClick: props.onClick, "data-action-label": props.label }, props.label),
}));

jest.mock("@core/ui/fields", () => ({
  CustomTextField: (props: { label: string; value: string; trailingAction?: React.ReactNode; onChange(value: string): void }) => {
    const { trailingAction, ...controlProps } = props;
    const trailingLabel = React.isValidElement(trailingAction) ? trailingAction.props.label : undefined;
    return React.createElement("custom-text-field", { ...controlProps, "data-trailing-label": trailingLabel });
  },
  DropdownField: (props: { label: string; options: readonly unknown[]; onChange(value: string): void }) =>
    React.createElement("dropdown-field", props),
}));

jest.mock("@core/ui/InlineAlert", () => ({
  InlineAlert: (props: { message?: string }) => React.createElement("inline-alert", props),
}));

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ error: mockToastError }),
}));

jest.mock("@features/tickets/components/TicketForm/TicketSerialPicker", () => ({
  TicketSerialPicker: (props: unknown) => React.createElement("serial-picker", { ...props as object, label: "Số sê-ri" }),
}));

describe("TicketForm", () => {
  beforeEach(() => {
    mockToastError.mockClear();
  });

  it("submits prefilled intake values through the real form and catalog hooks without selecting the serial again", async () => {
    // The Node renderer has no body scroll styles; mock only the modal surface.
    const modalMock = jest.spyOn(ModalModule, "Modal").mockImplementation(({ children }) =>
      React.createElement("modal", null, children));
    const customer = { id: 20, code: "CUST-01", label: "Khách hàng 01" };
    const project = { id: 10, code: "PRJ-01", label: "Dự án 01", customerId: 20, isActive: true };
    const device = { id: 901, label: "Router", serial: "SN-901", supportProjectId: 10 };
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([customer]),
      loadProjects: jest.fn().mockResolvedValue([project]),
      loadDeviceOptions: jest.fn().mockResolvedValue({ options: [device] }),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10, severities: [{ id: 2, code: "HIGH", level: "Cao" }], issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([{ value: "P2", label: "P2" }]),
      loadTicketTypes: jest.fn().mockResolvedValue([{ value: "Incident", label: "Sự cố" }]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({ policyCode: "SLA-01" }),
      resolveSerial: jest.fn().mockResolvedValue({
        customerId: 20, projectId: 10, serialNumber: "SN-901", device, projects: [project],
      }),
    };
    const onSubmit = jest.fn();
    let renderer!: ReturnType<typeof create>;
    try {
      await act(async () => {
        renderer = create(React.createElement(TicketForm, {
          initialValues: {
            summary: "Yêu cầu từ Intake", description: "Thiết bị mất kết nối",
            requesterEmail: "requester@ctin.vn", source: "Email",
            customerId: 20, supportProjectId: 10, deviceId: 901, serial: "SN-901",
            severityId: 2, priority: "P2", ticketType: "Incident",
          },
          catalogAdapter: catalogAdapter as unknown as TicketCatalogAdapter,
          onSubmit,
        }));
      });

      expect(catalogAdapter.resolveSerial).toHaveBeenCalledTimes(1);
      expect(catalogAdapter.resolveSlaConfiguration).toHaveBeenLastCalledWith(10, 2);
      expect(renderer.root.findByProps({ "aria-label": "SLA áp dụng" }).children.join(""))
        .toBe("SLA-01");
      act(() => renderer.root.findByProps({ "data-action-label": "Tạo phiếu yêu cầu" }).props.onClick());
      const confirmation = renderer.root.findByType(TicketConfirmDialog);
      expect(confirmation.props.isOpen).toBe(true);
      expect(confirmation.props.summary).toMatchObject({
        customerName: "Khách hàng 01", projectName: "Dự án 01", scopeResolutionState: "Matched",
      });
      await act(async () => { confirmation.props.onConfirm(); });
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
        customerId: 20, supportProjectId: 10, deviceId: 901, serial: "SN-901", severityId: 2,
      }));
      expect(catalogAdapter.resolveSerial).toHaveBeenCalledTimes(1);
    } finally {
      act(() => { renderer?.unmount(); });
      modalMock.mockRestore();
    }
  });

  it("starts the support scope with an editable serial dropdown before manual catalog fields", () => {
    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "",
        description: "",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        serial: "",
      },
      onSubmit: jest.fn(),
    }));

    const serialField = renderer.root.findByProps({ label: "Số sê-ri" });
    expect(serialField.props.label).toBe("Số sê-ri");
    expect(serialField.props.onCommit).toEqual(expect.any(Function));
    expect(renderer.root.findAllByProps({ "data-trailing-label": "Kiểm tra SN" })).toHaveLength(0);
    const labels = renderer.root.findAll((node) => typeof node.props.label === "string")
      .map((node) => node.props.label as string);
    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain("Chọn loại phiếu yêu cầu để hệ thống xác định các trường bắt buộc.");
    expect(labels.indexOf("Số sê-ri")).toBeLessThan(labels.indexOf("Khách hàng"));
  });

  it("renders assignment directly below classification", () => {
    const renderer = create(React.createElement(TicketForm, {
      initialValues: { summary: "", description: "", requesterEmail: "requester@ctin.vn", source: "Portal", serial: "" },
      onSubmit: jest.fn(),
    }));
    const labels = renderer.root.findAll((node) => typeof node.props.label === "string")
      .map((node) => node.props.label as string);

    expect(labels).toContain("Nhóm phụ trách");
    expect(labels).toContain("Nhân viên phụ trách");
    expect(labels.indexOf("Loại phiếu yêu cầu")).toBeLessThan(labels.indexOf("Nhóm phụ trách"));
  });

  it("renders only Email and Hotline options in the intake channel dropdown", () => {
    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "",
        description: "",
        requesterEmail: "requester@ctin.vn",
        source: "Email",
        serial: "",
      },
      onSubmit: jest.fn(),
    }));

    const channelField = renderer.root.findByProps({ label: "Kênh tiếp nhận" });
    expect(channelField.props.options).toEqual([
      { value: "Email", label: "Email" },
      { value: "Hotline", label: "Hotline" },
    ]);
  });

  it.each(["Software", "Service Request"])("marks the serial field optional and manual scope required for %s", (ticketType) => {
    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Không đăng nhập được ứng dụng",
        description: "Người dùng không thể đăng nhập.",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 2,
        priority: "P2",
        ticketType,
        serial: "",
      },
      onSubmit: jest.fn(),
    }));

    const serialField = renderer.root.findByProps({ label: "Số sê-ri" });
    expect(serialField.props.required).toBe(false);
    expect(renderer.root.findByProps({ label: "Khách hàng" }).props.required).toBe(true);
    expect(renderer.root.findByProps({ label: "Dự án" }).props.required).toBe(true);
    expect(JSON.stringify(renderer.toJSON())).toContain("Số sê-ri không bắt buộc cho loại phiếu này");
  });

  it("marks the serial field required for Incident", () => {
    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "",
        description: "",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        ticketType: "Incident",
        serial: "",
      },
      onSubmit: jest.fn(),
    }));

    expect(renderer.root.findByProps({ label: "Số sê-ri" }).props.required).toBe(true);
    expect(renderer.root.findByProps({ label: "Khách hàng" }).props.required).toBe(false);
    expect(renderer.root.findByProps({ label: "Dự án" }).props.required).toBe(false);
  });

  it("does not mark the serial field required before a ticket type is selected", () => {
    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "",
        description: "",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        serial: "",
      },
      onSubmit: jest.fn(),
    }));

    expect(renderer.root.findByProps({ label: "Số sê-ri" }).props.required).toBe(false);
    expect(renderer.root.findByProps({ label: "Khách hàng" }).props.required).toBe(false);
    expect(renderer.root.findByProps({ label: "Dự án" }).props.required).toBe(false);
  });

  it("uses one full-width responsive surface at the approved layout checkpoints", () => {
    const stylesheet = readFileSync(
      join(process.cwd(), "src/features/tickets/styles/TicketForm.module.scss"),
      "utf8",
    );

    expect(stylesheet).toMatch(/\.form\s*\{[\s\S]*?width:\s*100%;/);
    expect(stylesheet).not.toMatch(/\.form\s*\{[\s\S]*?max-width:\s*1180px;/);
    expect(stylesheet).toMatch(/\.section\s*\{[\s\S]*?border:\s*0;[\s\S]*?border-bottom:/);
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(stylesheet).toContain("@media (min-width: 1025px)");
    expect(stylesheet).toMatch(/\.grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
    expect(stylesheet).toMatch(/\.grid\s*\{\s*grid-template-columns:\s*1fr;/);
    expect(stylesheet).toMatch(/\.actions\s*\{\s*flex-direction:\s*column;/);
  });

  it("uses the BA-approved Tiêu đề label for the Subject field", () => {
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: undefined,
          supportProjectId: undefined,
          serial: "",
        },
        onSubmit: jest.fn(),
      }),
    );

    const subjectInput = renderer.root.findByProps({ "aria-label": "Tiêu đề" });
    expect(subjectInput.props.value).toBe("");
    expect(renderer.root.findAllByProps({ "aria-label": "Tóm tắt" })).toHaveLength(0);
  });

  it("uses Tiêu đề consistently in the create confirmation", () => {
    const renderer = create(React.createElement(TicketConfirmDialog, {
      isOpen: true,
      summary: { summary: "Sự cố kết nối" },
      onCancel: jest.fn(),
      onConfirm: jest.fn(),
    }));

    const text = renderer.root.findAllByType("span").map((node) => node.children.join(""));
    expect(text).toContain("Tiêu đề yêu cầu");
    expect(text).not.toContain("Tóm tắt yêu cầu");
  });

  it("shows field-level messages for each invalid input instead of browser-native validation", async () => {
    const onSubmit = jest.fn();
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "not-an-email",
          source: "Portal",
          customerId: undefined,
          supportProjectId: undefined,
          severityId: undefined,
          priority: undefined,
          severity: "Medium",
          serial: "",
        },
        supportProjects: [{ id: 10, label: "Project A" }],
        supportCustomers: [{ id: 20, label: "Customer A" }],
        onSubmit,
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    const rendered = JSON.stringify(renderer.toJSON());
    expect(renderer.root.findAllByType("li")).toHaveLength(0);
    expect(rendered).toContain("Vui lòng kiểm tra các trường:");
    expect(rendered).toContain("Vui lòng nhập tiêu đề yêu cầu.");
    expect(rendered).toContain("Vui lòng nhập số sê-ri thiết bị.");
    expect(rendered).toContain("mức độ nghiêm trọng");
    expect(rendered).toContain("mức ưu tiên");
    expect(rendered).toContain("loại phiếu");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows one right-side error toast when form validation prevents ticket creation", async () => {
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          serial: "",
        },
        onSubmit: jest.fn(),
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    expect(mockToastError).toHaveBeenCalledWith(
      expect.stringContaining("Vui lòng kiểm tra các trường:"),
      { title: "Không thể tạo phiếu yêu cầu" },
    );
    expect(mockToastError).toHaveBeenCalledWith(
      expect.stringContaining("Số sê-ri: Vui lòng nhập số sê-ri thiết bị."),
      { title: "Không thể tạo phiếu yêu cầu" },
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });
    expect(mockToastError).toHaveBeenCalledTimes(1);
  });

  it("shows the expired Project label and Out of scope SLA warning", () => {
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "Thiết bị lỗi",
          description: "Mô tả",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 10,
          severityId: 2,
          priority: "P2",
          ticketType: "Incident",
          serial: "",
        },
        supportCustomers: [{ id: 20, label: "VNPT" }],
        supportProjects: [{ id: 10, code: "PRJ-10", label: "Dự án 10", isActive: false }],
        onSubmit: jest.fn(),
      }),
    );

    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain('"label":"Dự án 10"');
    expect(rendered).toContain('"badge":"Hết hạn"');
    expect(rendered).toContain("Dự án đã hết hạn. Ticket sẽ áp dụng SLA Ngoài phạm vi.");
  });

  it("renders the resolved severity Level separately from the applied SLA", () => {
    const source = readFileSync(
      join(process.cwd(), "src/features/tickets/components/TicketForm/TicketForm.tsx"),
      "utf8",
    );
    const classificationSource = readFileSync(
      join(process.cwd(), "src/features/tickets/components/TicketForm/TicketClassificationFields.tsx"),
      "utf8",
    );

    expect(source).toContain("vm.resolution.severityLevel");
    expect(source).toContain("severityDisplayOverride={severityDisplayOverride}");
    expect(source).toContain("severityRequired={!isOutOfScope}");
    expect(classificationSource).toContain('role="status" aria-label="Mức độ nghiêm trọng"');
    expect(classificationSource).toContain("severityDisplayOverride");
  });

  it("shows the OutOfScope severity Level separately from the applied SLA", async () => {
    const catalogAdapter = {
      loadPriorities: jest.fn().mockResolvedValue([{ value: "P2", label: "P2" }]),
      loadTicketTypes: jest.fn().mockResolvedValue([{ value: "Incident", label: "Sự cố" }]),
      resolveSerial: jest.fn().mockResolvedValue(undefined),
      resolveOutOfScopeSla: jest.fn().mockResolvedValue({
        policyCode: "Out of scope",
        severityId: 15,
        severityLevel: "15",
      }),
    };
    let renderer!: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(React.createElement(TicketForm, {
        initialValues: {
          summary: "Sự cố ngoài phạm vi",
          description: "Mô tả",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          serial: "UNKNOWN-SERIAL",
          ticketType: "Incident",
        },
        supportCustomers: [{ id: 20, label: "VNPT" }],
        catalogAdapter: catalogAdapter as unknown as TicketCatalogAdapter,
        onSubmit: jest.fn(),
      }));
    });

    expect(catalogAdapter.resolveOutOfScopeSla).toHaveBeenCalled();
    expect(renderer.root.findByProps({ "aria-label": "Mức độ nghiêm trọng" }).children.join(""))
      .toBe("15");
    expect(renderer.root.findByProps({ "aria-label": "SLA áp dụng" }).children.join(""))
      .toBe("Out of scope");
    renderer.unmount();
  });

  it("renders a contextual Customer-Project warning inside the support scope", () => {
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "Thiết bị lỗi",
          description: "Mô tả",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 10,
          serial: "",
        },
        supportCustomers: [{ id: 20, label: "VNPT" }],
        supportProjects: [{ id: 10, code: "PRJ-10", label: "Dự án 10", customerId: 20 }],
        scopeError: {
          message: "Dự án PRJ-10 không thuộc khách hàng VNPT. Vui lòng chọn lại dự án thuộc đúng khách hàng.",
          context: { scope: "Project", projectCode: "PRJ-10", customerName: "VNPT" },
        },
        onSubmit: jest.fn(),
      }),
    );

    expect(JSON.stringify(renderer.toJSON())).toContain("Dự án PRJ-10 không thuộc khách hàng VNPT");
  });

  it("reloads Project options for the Customer the user just selected", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, code: "PRJ-01", label: "PRJ-01 - Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([{ id: 2, code: "SVRT-02", label: "Medium" }]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [{ id: 2, code: "SVRT-02", level: "Medium" }],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([]),
      loadTicketTypes: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({ policyCode: "SLA-01" }),
    };
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: undefined,
          supportProjectId: undefined,
          serial: "",
        },
        catalogAdapter: catalogAdapter as any,
        onSubmit: jest.fn(),
      }),
    );

    await act(async () => {
      const customerField = renderer.root.findAll((field) => typeof field.props.label === "string")
        .find((field) => field.props.label === "Khách hàng");
      customerField!.props.onChange("20");
      await Promise.resolve();
    });

    expect(catalogAdapter.loadProjects).toHaveBeenCalledWith(20);
    const projectField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Dự án");
    expect(projectField!.props.options).toEqual([
      { value: "10", label: "PRJ-01 - Project A" },
    ]);

    await act(async () => {
      projectField!.props.onChange("10");
      await Promise.resolve();
    });

    expect(catalogAdapter.loadProjectSlaCoverage).toHaveBeenCalledWith(10);
    expect(catalogAdapter.loadPriorities).toHaveBeenCalledTimes(1);
    expect(catalogAdapter.loadTicketTypes).toHaveBeenCalledTimes(1);
    expect(catalogAdapter.loadSupportTeams).toHaveBeenCalledTimes(1);
  });

  it.each(["Software", "Service Request"])("creates a %s ticket from an initially empty scope after selecting type, Customer and Project", async (ticketType) => {
    const modalMock = jest.spyOn(ModalModule, "Modal").mockImplementation(({ children }) =>
      React.createElement("modal", null, children));
    const customer = { id: 20, code: "CUST-01", label: "Khách hàng 01" };
    const project = { id: 10, code: "PRJ-01", label: "Dự án 01", customerId: 20, isActive: true };
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([customer]),
      loadProjects: jest.fn().mockResolvedValue([project]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        preferredSeverityId: 2,
        severities: [{ id: 2, code: "HIGH", level: "Cao" }],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([{ value: "P2", label: "P2" }]),
      loadTicketTypes: jest.fn().mockResolvedValue([
        { value: "Software", label: "Phần mềm" },
        { value: "Service Request", label: "Dịch vụ" },
      ]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({ policyCode: "SLA-SOFTWARE" }),
    };
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    let renderer!: ReturnType<typeof create>;
    const flush = async (count = 8): Promise<void> => {
      await act(async () => {
        for (let index = 0; index < count; index += 1) await Promise.resolve();
      });
    };
    const findDropdown = (label: string) => renderer.root.findAll((field) => field.type === "dropdown-field"
      && field.props.label === label)[0];

    try {
      renderer = create(React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          serial: "",
        },
        catalogAdapter: catalogAdapter as unknown as TicketCatalogAdapter,
        onSubmit,
      }));
      await flush();

      await act(async () => { findDropdown("Loại phiếu yêu cầu").props.onChange(ticketType); });
      await act(async () => { findDropdown("Khách hàng").props.onChange("20"); });
      await flush();
      await act(async () => { findDropdown("Dự án").props.onChange("10"); });
      await flush(12);

      const summary = renderer.root.findByProps({ "aria-label": "Tiêu đề" });
      const description = renderer.root.findByProps({ "aria-label": "Mô tả" });
      summary.props.onChange({ target: { value: "Không đăng nhập được ứng dụng" } });
      description.props.onChange({ target: { value: "Người dùng không thể đăng nhập." } });
      const priority = renderer.root.findAll((field) => field.type === "input"
        && typeof field.props.placeholder === "string"
        && field.props.placeholder.includes("mức ưu tiên"))[0];
      priority.props.onChange({ target: { value: "P2" } });
      await flush(12);

      await act(async () => {
        renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
      });
      const confirmation = renderer.root.findByType(TicketConfirmDialog);
      expect(confirmation.props.isOpen).toBe(true);
      expect(confirmation.props.summary).toMatchObject({
        customerName: "Khách hàng 01",
        projectName: "Dự án 01",
        ticketTypeLabel: ticketType === "Software" ? "Phần mềm" : "Dịch vụ",
        slaName: "SLA-SOFTWARE",
      });

      await act(async () => { confirmation.props.onConfirm(); });
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
        customerId: 20,
        supportProjectId: 10,
        ticketType,
        serial: "",
        severityId: 2,
        priority: "P2",
      }));
    } finally {
      act(() => { renderer?.unmount(); });
      modalMock.mockRestore();
    }
  });

  it("renders classification and loads SLA-covered severities during Create", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, label: "Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([{ id: 2, code: "SVRT-02", label: "Medium" }]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        preferredSeverityId: 2,
        severities: [
          { id: 2, code: "SVRT-02", level: "Medium" },
          { id: 3, code: "SVRT-03", level: "High" },
        ],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([{ value: "P2", label: "P2" }]),
      loadTicketTypes: jest.fn().mockResolvedValue([{ value: "Incident", label: "Incident" }]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({
        state: "NotConfigured",
      }),
    };

    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Covered severity",
        description: "",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 1,
        priority: "P2",
        ticketType: "Incident",
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      onSubmit: jest.fn(),
    }));

    await act(async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    });

    const severityField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Mức độ nghiêm trọng");
    expect(severityField!.props.options).toEqual([
      { value: "2", label: "Medium" },
      { value: "3", label: "High" },
    ]);
    expect(severityField!.props.value).toBe("2");
    expect(severityField!.props.disabled).toBe(false);
    expect(catalogAdapter.loadProjectSlaCoverage).toHaveBeenCalledWith(10);
    expect(catalogAdapter.loadPriorities).toHaveBeenCalledTimes(1);
    expect(catalogAdapter.loadTicketTypes).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(renderer.toJSON())).toContain("Thông tin dịch vụ và điều phối đề xuất");
  });

  it("shows an explicit loading state while resolving Project SLA severity coverage", () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([]),
      loadProjects: jest.fn().mockResolvedValue([]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadProjectSlaCoverage: jest.fn().mockReturnValue(new Promise(() => undefined)),
      loadPriorities: jest.fn().mockResolvedValue([]),
      loadTicketTypes: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn(),
    };

    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Loading coverage",
        description: "Loading coverage",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 99,
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      onSubmit: jest.fn(),
    }));

    const severityField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Mức độ nghiêm trọng");
    expect(severityField).toBeDefined();
    expect(severityField!.props.placeholder).toBe("Đang tải mức độ nghiêm trọng...");
    expect(severityField!.props.value).toBe("");
    expect(severityField!.props.className).toContain("selectFieldLoading");
    expect(severityField!.props.disabled).toBe(true);
    expect(JSON.stringify(renderer.toJSON())).toContain("Đang tải mức độ nghiêm trọng theo liên kết SLA của dự án...");
  });

  it("keeps the SLA preview pending until the mandatory serial is checked", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([]),
      loadProjects: jest.fn().mockResolvedValue([]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [],
        issues: [{ code: "NoMapping", message: "Project #10 has no valid SLA mapping." }],
      }),
      loadPriorities: jest.fn().mockResolvedValue([]),
      loadTicketTypes: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn(),
    };

    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Missing coverage",
        description: "Missing coverage",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 99,
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      onSubmit: jest.fn(),
    }));

    await act(async () => {
      for (let index = 0; index < 8; index += 1) await Promise.resolve();
    });

    const severityField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Mức độ nghiêm trọng");
    expect(severityField!.props.options).toEqual([]);
    expect(severityField!.props.value).toBe("");
  });

  it("resolves ADM routing once classification and SLA are available", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, code: "CUST-01", label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, code: "PRJ-01", label: "Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([{ id: 2, code: "HIGH", label: "High" }]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [{ id: 2, code: "HIGH", level: "High" }],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([{ value: "P2", label: "P2" }]),
      loadTicketTypes: jest.fn().mockResolvedValue([{ value: "Incident", label: "Incident" }]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({
        policyCode: "SLA-01",
        policyRevisionLabel: "1.0",
        responseMinutes: 30,
        resolutionMinutes: 480,
      }),
    };
    const routingAdapter = {
      suggestTeam: jest.fn().mockResolvedValue({
        suggestedTeam: {
          teamId: 7,
          teamCode: "TEAM-NET",
          teamName: "Network Support",
          totalScore: 90,
          highestPriority: 10,
          matchReasons: ["Khớp Khách hàng: CUST-01"],
        },
        rankedTeams: [],
        isConflict: false,
        requiresManualDispatch: false,
      }),
    };

    create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Routing preview",
        description: "Verify routing settles",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      routingAdapter: routingAdapter as any,
      onSubmit: jest.fn(),
    }));

    await act(async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    });

    expect(routingAdapter.suggestTeam).toHaveBeenCalledTimes(1);
    expect(routingAdapter.suggestTeam).toHaveBeenCalledWith(expect.objectContaining({
      customerKey: "CUST-01",
      projectKey: "PRJ-01",
      severity: "HIGH",
      slaKey: "SLA-01",
    }));
  });

  describe("TicketAttachmentField", () => {
    it("renders full dropzone when no attachments exist", () => {
      const { TicketAttachmentField } = require("@features/tickets/components/TicketForm/TicketAttachmentField");
      const renderer = create(
        React.createElement(TicketAttachmentField, {
          attachments: [],
          onChangeAttachments: jest.fn(),
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Kéo thả tệp vào đây hoặc");
      expect(json).toContain("Chọn tệp từ máy tính");
      expect(json).toContain("Hỗ trợ tài liệu, hình ảnh và nhật ký hệ thống (tối đa 10 MB)");
      expect(json).not.toContain("Kéo thả thêm tệp hoặc Bấm vào đây để chọn thêm...");
    });

    it("renders chips and compact dropzone when attachments exist", () => {
      const { TicketAttachmentField } = require("@features/tickets/components/TicketForm/TicketAttachmentField");
      const onChangeAttachments = jest.fn();
      const renderer = create(
        React.createElement(TicketAttachmentField, {
          attachments: [
            { id: "intake_att_1", name: "Bang-Thac-Si-Quan-Tri-Kinh-Doanh-MBA.webp", size: 45260, status: "ready", isExisting: true },
            { id: "intake_att_2", name: "PDF 2.0 image with BPC.pdf", size: 9011, status: "ready", isExisting: true },
          ],
          onChangeAttachments,
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Tệp đính kèm hiện có (2):");
      expect(json).toContain("Bang-Thac-Si-Quan-Tri-Kinh-Doanh-MBA.webp");
      expect(json).toContain("PDF 2.0 image with BPC.pdf");
      expect(json).toContain("Kéo thả thêm tệp hoặc Bấm vào đây để chọn thêm...");
      expect(json).toContain("(Tối đa 10 MB)");

      // Test remove button
      const removeButtons = renderer.root.findAllByProps({ "aria-label": "Xóa Bang-Thac-Si-Quan-Tri-Kinh-Doanh-MBA.webp" });
      expect(removeButtons.length).toBeGreaterThan(0);
      removeButtons[0].props.onClick({ stopPropagation: jest.fn() });
      expect(onChangeAttachments).toHaveBeenCalledWith([
        { id: "intake_att_2", name: "PDF 2.0 image with BPC.pdf", size: 9011, status: "ready", isExisting: true },
      ]);
    });

    it("rejects attachments outside the shared Worklog policy", () => {
      const { TicketAttachmentField } = require("@features/tickets/components/TicketForm/TicketAttachmentField");
      const onChangeAttachments = jest.fn();
      const renderer = create(
        React.createElement(TicketAttachmentField, {
          attachments: [],
          onChangeAttachments,
        }),
      );
      const fileInput = renderer.root.findByProps({ type: "file" });
      const largeFile = {
        name: "large.pdf",
        size: 10 * 1024 * 1024 + 1,
        type: "application/pdf",
      } as File;

      fileInput.props.onChange({ target: { files: [largeFile] } });

      expect(onChangeAttachments).not.toHaveBeenCalled();
      expect(JSON.stringify(renderer.toJSON())).toContain("large.pdf: kích thước vượt quá giới hạn 10 MB");
    });
  });

  describe("TicketSystemResolutionCard", () => {
    it("shows independent customer and vendor support badges", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const customerEndAt = new Date(Date.now() + 10 * 86400000).toISOString();
      const vendorEndAt = new Date(Date.now() + 90 * 86400000).toISOString();
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: true,
            projectName: "Dự án kiểm thử",
            deviceName: "Thiết bị kiểm thử",
            customerSupportEndAt: customerEndAt,
            vendorSupportEndAt: vendorEndAt,
          },
        }),
      );
      const text = JSON.stringify(renderer.toJSON());
      expect(text).toContain("Hạn hỗ trợ khách hàng");
      expect(text).toContain("Sắp hết hạn");
      expect(text).toContain("Hạn hỗ trợ hãng");
      expect(text).toContain("Đang hiệu lực");
      expect(text.indexOf("Thiết bị / Số Serial")).toBeLessThan(text.indexOf("Hạn hỗ trợ khách hàng"));
      expect(text.indexOf("Hạn hỗ trợ khách hàng")).toBeLessThan(text.indexOf("Hạn hỗ trợ hãng"));
    });

    it("renders placeholder when data is not enough", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: { hasEnoughData: false },
        }),
      );
      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Thông tin dịch vụ và điều phối đề xuất");
      expect(json).toContain("Hoàn tất thông tin phiếu để xem đầy đủ thông tin dịch vụ.");
    });

    it("renders two-panel layout, elevated status pill, SLA badge, and monospace serial tag", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: true,
            customerName: "Khách hàng kiểm thử CTIN",
            projectName: "Dự án kiểm thử CTIN",
            customerSupportEndAt: "2028-03-11T00:00:00.000Z",
            deviceName: "SFP GE module - ONS Family",
            serialNumber: "AGM1903J0CX",
            vendorSupportEndAt: "2027-08-18T00:00:00.000Z",
            slaName: "VNPT-CRITICAL",
            firstResponseTarget: "Hạn 17:29:03 23/8/2026",
            resolutionTarget: "Hạn 18:00:00 7/10/2026",
            recommendedTeam: "Đội hỗ trợ #7",
            isProjectActive: true,
            routingPresentation: {
              state: "manual",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Đội hỗ trợ #7",
              statusVariant: "warning",
              explanation: "Chưa khớp tiêu chí tự động cụ thể. Đề xuất Đội mặc định để quản trị viên điều phối thủ công.",
              candidates: [],
              hasDisclosure: false,
              canRetry: false,
            },
          },
        }),
      );

      const statusPill = renderer.root.findByProps({ "data-testid": "service-status-pill" });
      expect(statusPill).toBeDefined();

      const serialSpan = renderer.root.findByProps({ title: "Số Serial" });
      expect(serialSpan.props.children).toBe("AGM1903J0CX");

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Phạm vi & Thiết bị");
      expect(json).toContain("Cam kết SLA & Điều phối");
      expect(json).toContain("VNPT-CRITICAL");
      expect(json).toContain("Đang hoạt động");
      expect(json).toContain("Hạn hỗ trợ hãng");
      expect(json).toContain("Hạn hỗ trợ khách hàng");
      expect(json).toContain("11/3/2028");
      expect(json).not.toContain("Hạn hỗ trợ hãng:");
      expect(json).toContain("Chưa khớp tiêu chí tự động cụ thể. Đề xuất Đội mặc định để quản trị viên điều phối thủ công.");
    });

    it("renders assignment group and member suggestions inside the ADM area", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: true,
            customerName: "Khách hàng kiểm thử",
            projectName: "Dự án kiểm thử",
            slaName: "SLA-GOLD",
            routingPresentation: {
              state: "manual",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Đề xuất cũ",
              statusVariant: "warning",
              explanation: "Không nên hiển thị khi đã có đề xuất phân công.",
              candidates: [],
              hasDisclosure: false,
              canRetry: false,
            },
          },
          assignmentRecommendation: {
            title: "Team 7 (TEAM-7)",
            suggestedTeam: {
              teamId: 7,
              teamCode: "TEAM-7",
              teamName: "Team 7",
              totalScore: 95,
              highestPriority: 10,
              matchReasons: ["Hạ tầng mạng khớp", "Hạ tầng mạng khớp", "Khu vực Miền Nam"],
              eligibleMemberIds: ["agent@ctin.vn"],
              eligibleMemberCount: 1,
            },
            suggestedMember: { userId: "agent@ctin.vn", userName: "Agent" },
            suggestedMemberIsLeader: true,
            matchReasons: ["Hạ tầng mạng khớp", "Hạ tầng mạng khớp", "Khu vực Miền Nam"],
            isLoading: false,
          },
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Nhóm hỗ trợ đề xuất (ADM)");
      expect(json).toContain("Gợi ý phân bổ:");
      expect(json).toContain("Team 7 (TEAM-7)");
      const recommendationMeta = renderer.root.findByProps({ className: "recommendMeta" });
      expect(recommendationMeta.children.join("")).toBe("1 nhân sự phù hợp");
      expect(json).toContain("Tự điền nhân viên phụ trách: ");
      expect(json).toContain("Agent");
      expect(json).not.toContain("Không nên hiển thị khi đã có đề xuất phân công.");
      expect(renderer.root.findAll((node) => node.props.className === "admRecommendationBox")).toHaveLength(1);
    });

    it("renders OutOfScope routing explanation in placeholder when scope is OutOfScope and data not enough", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: false,
            scopeResolutionState: "OutOfScope",
            routingPresentation: {
              state: "out-of-scope",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Ngoài phạm vi",
              statusVariant: "neutral",
              explanation: "Phiếu ngoài phạm vi (chưa gắn Dự án), hệ thống không chạy điều phối tự động lúc tạo. Việc phân bổ nhóm sẽ thực hiện sau.",
              candidates: [],
              hasDisclosure: false,
              canRetry: false,
            },
          },
        }),
      );
      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Số sê-ri ngoài phạm vi");
      expect(json).toContain("Phiếu ngoài phạm vi (chưa gắn Dự án), hệ thống không chạy điều phối tự động lúc tạo. Việc phân bổ nhóm sẽ thực hiện sau.");
    });

    it("renders preliminary notice and disclosure when suggestedTeam is resolved", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const onRetryRouting = jest.fn();
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: true,
            customerName: "Khách hàng VNPT",
            projectName: "Dự án Hiện đại hóa",
            slaName: "SLA-GOLD",
            isProjectActive: true,
            routingPresentation: {
              state: "suggested",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Đội WAN (TEAM-WAN)",
              statusVariant: "success",
              explanation: "Nhóm hỗ trợ được đề xuất tự động theo quy tắc tiếp nhận.",
              preliminaryNotice: "Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự. Điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công.",
              candidates: [
                {
                  teamId: 12,
                  teamCode: "TEAM-WAN",
                  teamName: "Đội WAN",
                  highestPriority: 5,
                  totalScore: 90,
                  matchReasons: ["Khớp Khách hàng: VNPT"],
                  isRecommended: true,
                },
              ],
              hasDisclosure: true,
              canRetry: false,
            },
          },
          onRetryRouting,
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Đội WAN (TEAM-WAN)");
      expect(json).toContain("Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự");
      expect(json).toContain("Điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công");
      expect(json).toContain("Xem cách hệ thống chọn nhóm");
      expect(json).toContain("Số ưu tiên nhỏ hơn được xét trước; điểm là tham khảo và không quyết định thứ hạng độc lập.");
    });

    it("renders error state with retry button inside routing recommendation", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const onRetry = jest.fn();
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: true,
            customerName: "Khách hàng VNPT",
            projectName: "Dự án Hiện đại hóa",
            slaName: "SLA-GOLD",
            isProjectActive: true,
            routingPresentation: {
              state: "error",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Lỗi tra cứu gợi ý",
              statusVariant: "error",
              explanation: "Không thể lấy gợi ý ADM: Mất kết nối mạng tới ADM",
              candidates: [],
              hasDisclosure: false,
              canRetry: true,
            },
          },
          onRetryRouting: onRetry,
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Lỗi tra cứu gợi ý");
      expect(json).toContain("Mất kết nối mạng tới ADM");

      const retryBtn = renderer.root.findByProps({ "data-action-label": "Thử lại gợi ý" });
      expect(retryBtn).toBeDefined();
      act(() => {
        retryBtn.props.onClick();
      });
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("renders SLA loading in card even when hasEnoughData is false", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: false,
            customerName: "Khách hàng VNPT",
            projectName: "Dự án VNPT",
            isResolvingSla: true,
            routingPresentation: {
              state: "loading",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Đang kiểm tra SLA...",
              statusVariant: "info",
              explanation: "Đang kiểm tra SLA đã phát hành để xác định quy tắc điều phối nhóm.",
              candidates: [],
              hasDisclosure: false,
              canRetry: false,
            },
          },
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Đang kiểm tra SLA...");
      expect(json).toContain("Hoàn tất thông tin phiếu để xem đầy đủ thông tin dịch vụ.");
      expect(json).not.toContain("Trong phạm vi");
      expect(json).not.toContain("Đã ngừng hoạt động");
    });

    it("renders SLA error in card even when hasEnoughData is false", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: false,
            customerName: "Khách hàng VNPT",
            projectName: "Dự án VNPT",
            slaResolutionError: "Mất kết nối cấu hình SLA",
            routingPresentation: {
              state: "error",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Lỗi cấu hình SLA",
              statusVariant: "error",
              explanation: "Không thể xác định SLA: Mất kết nối cấu hình SLA.",
              candidates: [],
              hasDisclosure: false,
              canRetry: false,
            },
          },
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Lỗi cấu hình SLA");
      expect(json).toContain("Mất kết nối cấu hình SLA");
      expect(json).toContain("Hoàn tất thông tin phiếu để xem đầy đủ thông tin dịch vụ.");
      expect(json).not.toContain("Trong phạm vi");
      expect(json).not.toContain("Đã ngừng hoạt động");
    });

    it("renders accurate missing-input prompt naming only the missing field", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: false,
            customerName: "Khách hàng VNPT",
            routingPresentation: {
              state: "missing-input",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Chưa đủ dữ liệu điều phối",
              statusVariant: "neutral",
              missingFields: ["Dự án", "Mức độ nghiêm trọng"],
              explanation: "Vui lòng chọn: Dự án, Mức độ nghiêm trọng để hệ thống xác định nhóm hỗ trợ đề xuất.",
              candidates: [],
              hasDisclosure: false,
              canRetry: false,
            },
          },
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Vui lòng chọn: Dự án, Mức độ nghiêm trọng");
      expect(json).not.toContain("loại phiếu");
      expect(json).not.toContain("Trong phạm vi");
      expect(json).not.toContain("Đã ngừng hoạt động");
    });

    it("does not display Đã ngừng hoạt động or a confirmed Trong phạm vi for unresolved scope", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: false,
            isProjectActive: false,
            routingPresentation: {
              state: "missing-input",
              title: "Nhóm hỗ trợ đề xuất (ADM)",
              statusBadgeText: "Chưa đủ dữ liệu điều phối",
              statusVariant: "neutral",
              missingFields: ["Dự án"],
              explanation: "Vui lòng chọn: Dự án để hệ thống xác định nhóm hỗ trợ đề xuất.",
              candidates: [],
              hasDisclosure: false,
              canRetry: false,
            },
          },
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).not.toContain("Đã ngừng hoạt động");
      expect(json).not.toContain("Trong phạm vi");
      expect(json).toContain("Hoàn tất thông tin phiếu để xem đầy đủ thông tin dịch vụ.");
      expect(json).toContain("Vui lòng chọn: Dự án để hệ thống xác định nhóm hỗ trợ đề xuất.");
    });
  });
});
