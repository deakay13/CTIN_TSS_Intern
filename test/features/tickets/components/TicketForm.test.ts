import * as React from "react";
import { act, create } from "react-test-renderer";
import { readFileSync } from "fs";
import { join } from "path";

import { TicketForm } from "@features/tickets/components/TicketForm/TicketForm";
import { TicketConfirmDialog } from "@features/tickets/components/TicketForm/TicketConfirmDialog";

jest.mock("@core/ui/buttons", () => ({
  ActionButton: () => null,
}));

jest.mock("@core/ui/InlineAlert", () => ({
  InlineAlert: (props: { message?: string }) => React.createElement("inline-alert", props),
}));

jest.mock("@core/ui/fields", () => ({
  DropdownField: (props: { label: string; options: readonly unknown[]; onChange(value: string): void }) =>
    React.createElement("dropdown-field", props),
}));

describe("TicketForm", () => {
  it("uses one full-width responsive surface at the approved layout checkpoints", () => {
    const stylesheet = readFileSync(
      join(process.cwd(), "src/features/tickets/components/TicketForm/TicketForm.module.scss"),
      "utf8",
    );

    expect(stylesheet).toMatch(/\.form\s*\{[\s\S]*?width:\s*100%;/);
    expect(stylesheet).not.toMatch(/\.form\s*\{[\s\S]*?max-width:\s*1180px;/);
    expect(stylesheet).toMatch(/\.section\s*\{[\s\S]*?border:\s*0;[\s\S]*?border-bottom:/);
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(stylesheet).toContain("@media (min-width: 1025px)");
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
    expect(messages.some((message) => message.includes("khách hàng"))).toBe(true);
    expect(messages.some((message) => message.includes("dự án"))).toBe(true);
    expect(messages.some((message) => message.includes("mức độ nghiêm trọng"))).toBe(true);
    expect(messages.some((message) => message.includes("mức ưu tiên"))).toBe(true);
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
      .find((field) => field.props.label === "Mức độ nghiêm trọng");
    expect(catalogAdapter.loadProjectSlaCoverage).toHaveBeenCalledWith(10);
    expect(severityField!.props.options).toEqual([
      { value: "2", label: "Medium" },
    ]);
  });

  it("does not warn when the selected severity is covered but another severity is missing", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, label: "Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [{ id: 2, code: "SVRT-02", level: "Medium" }],
        issues: [{ severityId: 3, code: "NoMapping", message: "Missing mapping" }],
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

    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Covered severity",
        description: "",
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
      onSubmit: jest.fn(),
    }));

    await act(async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    });

    expect(renderer.root.findAll((node) =>
      (node.type as unknown as string) === "inline-alert" && node.props.type === "warning",
    )).toHaveLength(0);
  });

  it("does not restart ADM routing when routing state re-renders the Create form", async () => {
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
    expect(routingAdapter.suggestTeam).toHaveBeenCalledWith({
      customerKey: "CUST-01",
      projectKey: "PRJ-01",
      severity: "HIGH",
      slaKey: "SLA-01",
    });
  });
});
