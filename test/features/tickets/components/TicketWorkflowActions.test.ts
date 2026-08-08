import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    ConfirmDialog: (props: any) => ReactRenderer.createElement("confirm-dialog", props),
    DropdownField: (props: any) => ReactRenderer.createElement("dropdown-field", { ...props, "aria-label": props.label }),
  };
});
jest.mock("@core/ui/InlineAlert", () => ({ InlineAlert: () => null }));
jest.mock("@core/ui/SidePanel", () => {
  const ReactRenderer = require("react");
  return { SidePanel: (props: any) => props.isOpen ? ReactRenderer.createElement("side-panel", props, props.children) : null };
});

import { TicketWorkflowActions } from "@features/tickets/components/TicketWorkflowActions/TicketWorkflowActions";
import type { ITicket } from "@features/tickets";

const ticket: ITicket = {
  id: 7,
  ticketNumber: "TSS-0007",
  source: "Portal",
  status: "InProgress",
  region: "North",
  summary: "Mất kết nối dịch vụ",
  requesterEmail: "requester@ctin.vn",
};

describe("TicketWorkflowActions", () => {
  it("opens the real worklog form for an InProgress ticket", async () => {
    const onWorklog = jest.fn().mockResolvedValue(undefined);
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: [],
      capabilities: { canWorklog: true },
      onWorklog,
    }));

    const worklogButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "AddNotes");
    expect(worklogButton).toBeDefined();
    await act(async () => {
      worklogButton?.props.onClick();
    });
    expect(renderer.root.findAllByType("textarea")).toHaveLength(1);
  });

  it("opens triage from the action button without requiring legacy project dropdown data", async () => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, status: "Triage" as ITicket["status"] },
      availableStatuses: [],
      capabilities: { canTriage: true },
      onTriage: jest.fn(),
    }));

    const triageButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Tag");
    expect(triageButton).toBeDefined();
    await act(async () => {
      triageButton?.props.onClick();
    });
    expect(renderer.root.findAll((node) => String(node.type) === "dropdown-field").length).toBeGreaterThan(0);
  });

  it("keeps resolve and cancel out of the generic status update form", async () => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: ["Waiting", "Resolved", "Cancelled"],
      capabilities: { canWork: true, canResolve: true, canCancel: true },
      onChangeStatus: jest.fn(),
      onResolve: jest.fn(),
      onCancel: jest.fn(),
    }));

    const statusButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Sync");
    await act(async () => statusButton?.props.onClick());

    const statusDropdown = renderer.root.findAll((node) => String(node.type) === "dropdown-field")
      .find((field) => field.props.label === "Trạng thái tiếp theo");
    expect(statusDropdown?.props.options).toEqual([{ value: "Waiting", label: "Đang chờ" }]);
  });
});
