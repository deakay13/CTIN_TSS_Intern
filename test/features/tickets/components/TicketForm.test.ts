import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketForm } from "@features/tickets/components/TicketForm/TicketForm";
import { TicketConfirmDialog } from "@features/tickets/components/TicketForm/TicketConfirmDialog";

jest.mock("@core/ui/buttons", () => ({
  ActionButton: () => null,
}));

jest.mock("@core/ui/InlineAlert", () => ({
  InlineAlert: () => null,
}));

jest.mock("@core/ui/fields", () => ({
  DropdownField: (props: { label: string; options: readonly unknown[]; onChange(value: string): void }) =>
    React.createElement("dropdown-field", props),
}));

describe("TicketForm", () => {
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

    const text = renderer.root.findAllByType("th").map((node) => node.children.join(""));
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

    const messages = renderer.root.findAllByType("li").map((item) => String(item.children.join("")));
    expect(messages.some((message) => message.startsWith("Vui l"))).toBe(true);
    expect(messages).toContain("Vui lòng nhập tiêu đề yêu cầu.");
    expect(messages).toHaveLength(8);
    expect(messages.some((message) => message.includes("Customer"))).toBe(true);
    expect(messages.some((message) => message.includes("Project"))).toBe(true);
    expect(messages.some((message) => message.includes("Severity"))).toBe(true);
    expect(messages.some((message) => message.includes("Priority"))).toBe(true);
    expect(messages.some((message) => message.includes("loại phiếu"))).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("reloads Project options for the Customer the user just selected", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, label: "Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [{ id: 2, code: "SVRT-02", level: "Medium" }],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([]),
      loadTicketTypes: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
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
      { value: "10", label: "Project A" },
    ]);

    await act(async () => {
      projectField!.props.onChange("10");
      await Promise.resolve();
    });

    const severityField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Mức độ nghiêm trọng (Severity)");
    expect(catalogAdapter.loadProjectSlaCoverage).toHaveBeenCalledWith(10);
    expect(severityField!.props.options).toEqual([
      { value: "2", label: "Medium" },
    ]);
  });
});
