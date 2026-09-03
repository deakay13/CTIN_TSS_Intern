import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@core/ui/fields", () => ({
  DropdownField: () => null,
  ConfirmDialog: (props: any) => props.open
    ? React.createElement(
      "confirm-dialog",
      { ...props, "data-component": "cancel-create-dialog" },
      React.createElement("button", { "data-action": "keep-editing", onClick: props.onCancel }, props.cancelLabel),
      React.createElement("button", { "data-action": "cancel-create", onClick: props.onConfirm }, props.confirmLabel),
    )
    : null,
}));
jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return {
    InlineAlert: ({ message }: { message?: string }) => message
      ? ReactRenderer.createElement("div", { role: "alert" }, ReactRenderer.createElement("span", null, message))
      : null,
  };
});
jest.mock("@core/ui", () => {
  const ReactRenderer = require("react");
  return {
    Modal: (props: any) => props.isOpen
      ? ReactRenderer.createElement("modal", props, props.children, props.footer)
      : null,
    ModalPrimaryButton: (props: any) => ReactRenderer.createElement("button", { ...props, iconName: "Accept" }, props.children),
    ModalSecondaryButton: (props: any) => ReactRenderer.createElement("button", props, props.children),
  };
});
jest.mock("@features/tickets/components/TicketForm/TicketSerialPicker", () => {
  const ReactRenderer = require("react");
  return {
    TicketSerialPicker: (props: any) =>
      ReactRenderer.createElement("button", {
        role: "combobox",
        onKeyDown: () => props.onCommit?.(props.value || "SN-0004"),
      }),
  };
});

import type { ITicket } from "@features/tickets";
import { TicketCreatePage } from "@features/tickets/pages/createPage/TicketCreatePage";
const TicketIntakePage = TicketCreatePage;

const createdTicket: ITicket = {
  id: 8,
  ticketNumber: "TSS-0008",
  source: "Portal",
  status: "New",
  region: "North",
  summary: "Cannot access application",
  requesterEmail: "requester@ctin.vn",
  severity: "Medium",
};

const catalogProps = {
  catalogAdapter: {
    loadCustomers: jest.fn().mockResolvedValue([{ id: 20, label: "Customer A" }]),
    loadProjects: jest.fn().mockResolvedValue([
      { id: 10, label: "Project A", customerId: 20 },
      { id: 11, label: "Project B", customerId: 20 },
    ]),
    loadDevices: jest.fn().mockResolvedValue([{ id: 4, label: "Device 04", serial: "SN-0004", supportProjectId: 11 }]),
    loadProjectSlaCoverage: jest.fn().mockResolvedValue({
      projectId: 11,
      severities: [{ id: 2, code: "Medium", level: "Medium" }],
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
    resolveSerial: jest.fn().mockResolvedValue({
      customerId: 20,
      projectId: 11,
      serialNumber: "SN-0004",
      device: { id: 4, label: "Device 04", serial: "SN-0004", supportProjectId: 11 },
      projects: [{ id: 11, label: "Project B", customerId: 20, isActive: true }],
    }),
  } as any,
  supportCustomers: [{ id: 20, label: "Customer A" }],
  supportProjects: [
    { id: 10, label: "Project A", customerId: 20 },
    { id: 11, label: "Project B", customerId: 20 },
  ],
  supportDevices: [{ id: 4, label: "Device 04", serial: "SN-0004", supportProjectId: 11 }],
  severityOptions: [{ id: 2, code: "Medium", label: "Medium" }],
  priorityOptions: [{ value: "P2", label: "P2" }],
};

describe("TicketIntakePage", () => {
  const checkSerial = async (renderer: ReturnType<typeof create>): Promise<void> => {
    await act(async () => {
      const serialInput = renderer.root.findByProps({ role: "combobox" });
      serialInput.props.onKeyDown({ key: "Enter", preventDefault: jest.fn() });
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  it("uses an in-app confirmation before leaving the create page", async () => {
    const onCancel = jest.fn();
    const nativeConfirm = jest.spyOn(window, "confirm");
    const renderer = create(
      React.createElement(TicketIntakePage, {
        dataSource: { createTicket: jest.fn() },
        initialValues: {
          summary: "Draft ticket",
          description: "Unsaved content",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          serial: "",
        },
        onCancel,
        onCreated: jest.fn(),
      }),
    );

    await act(async () => {
      renderer.root.findByProps({ iconName: "Cancel" }).props.onClick();
    });

    const dialog = renderer.root.findByProps({ "data-component": "cancel-create-dialog" });
    expect(dialog.props.title).toBe("Hủy tạo phiếu yêu cầu?");
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();

    await act(async () => {
      renderer.root.findByProps({ "data-action": "cancel-create" }).props.onClick();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    nativeConfirm.mockRestore();
  });

  it("submits the complete intake values through the injected datasource", async () => {
    const createTicket = jest.fn().mockResolvedValue(createdTicket);
    const onCreated = jest.fn();
    const renderer = create(
      React.createElement(TicketIntakePage, {
        dataSource: { createTicket },
        initialValues: {
          summary: "Cannot access application",
          description: "The requester cannot open the application.",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 11,
          deviceId: 4,
          serial: "SN-0004",
          severityId: 2,
          priority: "P2",
          ticketType: "Incident",
          severity: "Medium",
        },
        ...catalogProps,
        onCreated,
      }),
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await checkSerial(renderer);
    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });
    await act(async () => {
      renderer.root.findByProps({ iconName: "Accept" }).props.onClick();
    });

    expect(createTicket).toHaveBeenCalledWith({
      attachments: [],
      summary: "Cannot access application",
      description: "The requester cannot open the application.",
      requesterName: "",
      requesterEmail: "requester@ctin.vn",
      source: "Portal",
      customerId: 20,
      projectId: 11,
      supportProjectId: 11,
      deviceId: 4,
      serial: "SN-0004",
      scopeStatus: "InScope",
      scopeResolutionState: "Matched",
      severityId: 2,
      severity: "Medium",
      priority: "P2",
      ticketType: "Incident",
    });
    expect(onCreated).toHaveBeenCalledWith(createdTicket);
  });

  it("renders a datasource error without navigating away from the form", async () => {
    const renderer = create(
      React.createElement(TicketIntakePage, {
        dataSource: { createTicket: jest.fn().mockRejectedValue(new Error("Unable to create ticket")) },
        initialValues: {
          summary: "Authentication failure",
          description: "The requester receives an authentication failure.",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 10,
          severityId: 2,
          priority: "P2",
          ticketType: "Incident",
          severity: "High",
          serial: "SN-0004",
        },
        ...catalogProps,
        onCreated: jest.fn(),
      }),
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await checkSerial(renderer);
    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });
    await act(async () => {
      renderer.root.findByProps({ iconName: "Accept" }).props.onClick();
    });

    const alertMessages = renderer.root.findAllByProps({ role: "alert" })
      .flatMap((alert) => alert.findAllByType("span"))
      .flatMap((span) => span.children.map(String));
    expect(alertMessages).toContain("Không thể tạo phiếu yêu cầu.");
    expect(renderer.root.findByType("form")).toBeDefined();
  });
});
