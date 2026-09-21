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
jest.mock("@core/ui/fields/CustomTextField", () => {
  const ReactRenderer = require("react");
  return {
    __esModule: true,
    default: (props: any) => ReactRenderer.createElement("input", props),
  };
});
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
  it("loads active support teams for assignment through the injected catalog adapter", async () => {
    const activeTeams = [{ value: "12", label: "Network Support Bắc (T001)" }];
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue(activeTeams),
      loadTeamMembers: jest.fn().mockResolvedValue([]),
    };
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: {
        ...ticket,
        status: "Assigned",
        assignedTeamId: 12,
        assigneeEmail: "agent@ctin.vn",
      },
      availableStatuses: [],
      capabilities: { canAssign: true },
      catalogAdapter: catalogAdapter as any,
      onSubmitAssignment: jest.fn(),
    }));

    const assignButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Contact");
    await act(async () => {
      assignButton?.props.onClick();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(catalogAdapter.loadSupportTeams).toHaveBeenCalledTimes(1);
    const teamDropdown = renderer.root
      .findAll((node) => String(node.type) === "dropdown-field")
      .find((field) => field.props.options?.some((option: { value: string }) => option.value === "12"));
    expect(teamDropdown?.props.options).toEqual(activeTeams);
  });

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
    expect(triageButton?.props.label).toBe("Điều chỉnh phân loại");
    await act(async () => {
      triageButton?.props.onClick();
    });
    expect(renderer.root.findAll((node) => String(node.type) === "dropdown-field").length).toBeGreaterThan(0);
  });

  it("keeps resolve and cancel out of the generic status update form", async () => {
    const onChangeStatus = jest.fn().mockResolvedValue(undefined);
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: ["Waiting", "Resolved", "Cancelled"],
      capabilities: { canWait: true, canResolve: true, canCancel: true },
      onChangeStatus,
      onResolve: jest.fn(),
      onCancel: jest.fn(),
    }));

    const statusButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Sync");
    await act(async () => statusButton?.props.onClick());

    const statusDropdowns = renderer.root.findAll((node) => String(node.type) === "dropdown-field");
    expect(statusDropdowns.find((field) => field.props.label === "Trạng thái tiếp theo")).toBeUndefined();
    const waitingReason = statusDropdowns.find((field) => field.props.label === "Lý do chờ");
    expect(waitingReason?.props.options).toHaveLength(4);
    act(() => waitingReason?.props.onChange("Customer"));
    const waitButtons = renderer.root.findAllByType("button").filter((button) => button.props.label === "Chuyển sang chờ");
    const waitButton = waitButtons[waitButtons.length - 1];
    await act(async () => {
      waitButton?.props.onClick();
      await Promise.resolve();
    });
    expect(onChangeStatus).toHaveBeenCalledWith("Waiting", "", "Customer", ticket.version);
  });

  it("starts and resumes work directly when RBAC and assignment allow it", async () => {
    const onChangeStatus = jest.fn().mockResolvedValue(undefined);
    const assigned = create(React.createElement(TicketWorkflowActions, {
      ticket: {
        ...ticket,
        status: "Assigned",
        assignedTeamId: 2,
        assigneeEmail: "agent@ctin.vn",
        version: '\"7\"',
      },
      availableStatuses: ["InProgress"],
      capabilities: { canWork: true },
      onChangeStatus,
    }));

    const startButton = assigned.root.findAllByType("button").find((button) => button.props.label === "Bắt đầu xử lý");
    expect(startButton).toBeDefined();
    await act(async () => {
      startButton?.props.onClick();
      await Promise.resolve();
    });
    expect(onChangeStatus).toHaveBeenLastCalledWith("InProgress", undefined, undefined, '\"7\"');

    const waiting = create(React.createElement(TicketWorkflowActions, {
      ticket: {
        ...ticket,
        status: "Waiting" as ITicket["status"],
        assignedTeamId: 2,
        assigneeEmail: "agent@ctin.vn",
      },
      availableStatuses: ["InProgress"],
      capabilities: { canWork: true },
      onChangeStatus,
    }));
    const resumeButton = waiting.root.findAllByType("button").find((button) => button.props.label === "Tiếp tục xử lý");
    expect(resumeButton).toBeDefined();
    await act(async () => {
      resumeButton?.props.onClick();
      await Promise.resolve();
    });
    expect(onChangeStatus).toHaveBeenLastCalledWith("InProgress", undefined, undefined, ticket.version);
  });

  it("does not expose Start when the assignment or canWork capability is missing", () => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, status: "Assigned", assignedTeamId: 2, assigneeEmail: undefined },
      availableStatuses: ["InProgress"],
      capabilities: { canWork: true },
      onChangeStatus: jest.fn(),
    }));

    expect(renderer.root.findAllByType("button").some((button) => button.props.label === "Bắt đầu xử lý")).toBe(false);
  });

  it("exposes scope correction only for an OutOfScope ticket with the existing update permission", () => {
    const onCorrectScope = jest.fn();
    const inScope = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, scopeStatus: "InScope", scopeResolutionState: "Matched" },
      availableStatuses: [],
      capabilities: { canCorrectScope: true },
      onCorrectScope,
    }));
    expect(inScope.root.findAllByType("button").some((button) => button.props.label === "Hiệu chỉnh phạm vi")).toBe(false);

    const outOfScope = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, scopeStatus: "OutOfScope", scopeResolutionState: "OutOfScope", version: '"3"' },
      availableStatuses: [],
      capabilities: { canCorrectScope: true },
      onCorrectScope,
    }));
    expect(outOfScope.root.findAllByType("button").some((button) => button.props.label === "Hiệu chỉnh phạm vi")).toBe(true);
  });

  it("exposes 'Chỉnh sửa thông tin phiếu' button for unassigned New tickets and hides standalone scope correction", async () => {
    const onUpdateMetadata = jest.fn();
    const onCorrectScope = jest.fn();

    const newUnassignedTicket: ITicket = {
      ...ticket,
      status: "New",
      assignedTeamId: undefined,
      assigneeEmail: undefined,
      scopeStatus: "OutOfScope",
      scopeResolutionState: "OutOfScope",
    };

    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: newUnassignedTicket,
      availableStatuses: [],
      onUpdateMetadata,
      onCorrectScope,
      capabilities: { canCorrectScope: true },
    }));

    const editMetadataButton = renderer.root.findAllByType("button").find((b) => b.props.label === "Chỉnh sửa thông tin phiếu");
    expect(editMetadataButton).toBeDefined();

    // Standalone "Hiệu chỉnh phạm vi" must be hidden at New
    const correctScopeButton = renderer.root.findAllByType("button").find((b) => b.props.label === "Hiệu chỉnh phạm vi");
    expect(correctScopeButton).toBeUndefined();

    // Click to open panel
    await act(async () => {
      editMetadataButton?.props.onClick();
      await Promise.resolve();
    });

    // Panel should open with title "Chỉnh sửa thông tin phiếu yêu cầu"
    const heading = renderer.root.findAllByType("h4").find((h) => h.children.includes("Chỉnh sửa thông tin phiếu yêu cầu"));
    expect(heading).toBeDefined();
  });

  it("exposes 'Chỉnh sửa thông tin phiếu' for New, Triage, and Assigned tickets, but hides for InProgress", () => {
    const onUpdateMetadata = jest.fn();

    const inProgressTicket: ITicket = {
      ...ticket,
      status: "InProgress",
      assignedTeamId: 5,
    };

    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: inProgressTicket,
      availableStatuses: [],
      onUpdateMetadata,
    }));

    expect(renderer.root.findAllByType("button").some((b) => b.props.label === "Chỉnh sửa thông tin phiếu")).toBe(false);

    const triageTicket: ITicket = {
      ...ticket,
      status: "Triaged",
    };
    const triageRenderer = create(React.createElement(TicketWorkflowActions, {
      ticket: triageTicket,
      availableStatuses: [],
      onUpdateMetadata,
    }));
    expect(triageRenderer.root.findAllByType("button").some((b) => b.props.label === "Chỉnh sửa thông tin phiếu")).toBe(true);

    const assignedTicket: ITicket = {
      ...ticket,
      status: "Assigned",
      assignedTeamId: 5,
    };
    const assignedRenderer = create(React.createElement(TicketWorkflowActions, {
      ticket: assignedTicket,
      availableStatuses: [],
      onUpdateMetadata,
    }));
    expect(assignedRenderer.root.findAllByType("button").some((b) => b.props.label === "Chỉnh sửa thông tin phiếu")).toBe(true);
  });

  it("renders null and hides 'Thao tác nhanh' when no actions are available and no panel is open", () => {
    const closedTicket: ITicket = {
      ...ticket,
      status: "Closed",
    };
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: closedTicket,
      availableStatuses: [],
      capabilities: {},
    }));

    expect(renderer.toJSON()).toBeNull();
  });
});
