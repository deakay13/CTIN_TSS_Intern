import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@fluentui/react/lib/Button", () => {
  const ReactRenderer = require("react");
  return {
    DefaultButton: (props: any) => ReactRenderer.createElement("default-button", props, props.text),
    PrimaryButton: (props: any) => ReactRenderer.createElement("primary-button", props, props.text),
  };
});
jest.mock("@fluentui/react/lib/Checkbox", () => {
  const ReactRenderer = require("react");
  return { Checkbox: (props: any) => ReactRenderer.createElement("checkbox", props) };
});
let mockRegisteredMobileActions: readonly any[] = [];
jest.mock("@features/layout/dynamicActions", () => ({
  useRegisterMobileActions: (_ownerKey: string, actions: readonly any[]) => {
    mockRegisteredMobileActions = actions;
  },
}));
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
  return { SidePanel: (props: any) => props.isOpen
    ? ReactRenderer.createElement("side-panel", props, props.children, props.footer)
    : null };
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

const getMenuItems = (renderer: any): any[] => {
  const button = renderer.root.findAllByType("default-button").find((item: any) => item.props.menuProps);
  return button?.props.menuProps.items || [];
};

const getMenuItem = (renderer: any, key: string): any => {
  const menuItem = getMenuItems(renderer).find((item) => item.key === key);
  if (menuItem) return menuItem;
  if (key === "apply-customization") return undefined;
  const icons: Record<string, string> = {
    status: "Sync", assign: "Contact", resolve: "Completed", worklog: "AddNotes",
    resolutionContent: "EditNote", milestone: "Clock", editMetadata: "Edit",
    correctScope: "Edit", triage: "Tag", cancel: "Delete", reopen: "Undo",
  };
  if (!icons[key]) return undefined;
  const button = renderer.root.findAllByType("button").find((item: any) => {
    if (key === "assign" && item.props.label === "Cập nhật thông tin") return true;
    if (key === "correctScope") return item.props.label === "Hiệu chỉnh phạm vi";
    if (key === "editMetadata") return item.props.label === "Chỉnh sửa thông tin phiếu";
    return item.props.iconName === icons[key];
  });
  return button && { key, text: button.props.label, checked: true, onClick: button.props.onClick };
};

describe("TicketWorkflowActions", () => {
  const defaultMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.localStorage.clear();
    mockRegisteredMobileActions = [];
  });
  afterEach(() => {
    window.matchMedia = defaultMatchMedia;
  });

  const setViewportWidth = (width: number): void => {
    window.matchMedia = ((query: string) => {
      const maxWidth = Number(query.match(/max-width:\s*(\d+)px/)?.[1]);
      return {
        matches: Number.isFinite(maxWidth) && width <= maxWidth,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(() => false),
      };
    }) as typeof window.matchMedia;
  };

  it("checks the default actions and keeps other operations configurable", () => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: [],
      capabilities: {
        canAssign: true,
        canUpdateResolutionContent: true,
        canCancel: true,
        canWorklog: true,
      },
      onSubmitAssignment: jest.fn(),
      onUpdateResolutionContent: jest.fn(),
      onCancel: jest.fn(),
      onWorklog: jest.fn(),
    }));
    const items = getMenuItems(renderer);

    expect(items.map((item) => item.key)).toEqual([
      "assign",
      "worklog",
      "resolutionContent",
      "cancel",
      "apply-divider",
      "apply-customization",
    ]);
    expect(getMenuItem(renderer, "assign")?.checked).toBe(true);
    expect(getMenuItem(renderer, "cancel")?.checked).toBe(false);
    expect(getMenuItem(renderer, "apply-customization")?.iconProps).toBeUndefined();
    expect(getMenuItem(renderer, "apply-customization")?.className).toBe("apply-action-item");
    expect(renderer.root.findAllByType("button").some((button) => button.props.iconName === "Contact")).toBe(true);
    const moreButton = renderer.root.findByType("default-button");
    expect(moreButton.props.text).toBe("Tùy chỉnh thao tác");
    expect(moreButton.props.styles.root.height).toBe(32);
    expect(moreButton.props.menuProps.useTargetWidth).toBe(true);
    expect(moreButton.props.menuProps.styles.root.minWidth).toBe(0);
    expect(moreButton.props.menuProps.styles.container.minWidth).toBeUndefined();
    expect(moreButton.props.menuProps.styles.container.maxWidth).toBe("calc(100vw - 32px)");
  });

  it("offers direct closure after resolve while a Ticket is in progress", () => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: [],
      capabilities: { canResolve: true, canClose: true, canWorklog: true },
      onResolve: jest.fn(),
      onClose: jest.fn(),
      onWorklog: jest.fn(),
    }));

    expect(renderer.root.findAllByType("button").map((button) => button.props.label)).toEqual([
      "Hoàn tất xử lý",
      "Đóng phiếu yêu cầu",
      "Ghi nhật ký xử lý",
    ]);
  });

  it.each([
    ["mobile", 375],
    ["tablet", 900],
    ["desktop", 1280],
  ])("keeps the workflow menu compact and viewport-safe at %s width", (_viewport, width) => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: [],
      capabilities: { canAssign: true, canResolve: true, canWorklog: true, canCancel: true },
      onSubmitAssignment: jest.fn(),
      onResolve: jest.fn(),
      onWorklog: jest.fn(),
      onCancel: jest.fn(),
    }));
    const menuStyles = renderer.root.findByType("default-button").props.menuProps.styles;

    expect(renderer.root.findByType("default-button").props.menuProps.useTargetWidth).toBe(true);
    expect(menuStyles.root.minWidth).toBe(0);
    expect(menuStyles.container.maxWidth).toBe("calc(100vw - 32px)");
  });

  it("renders only selected workflow actions as direct buttons", async () => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, assigneeEmail: "agent@ctin.vn" },
      availableStatuses: ["Waiting"],
      capabilities: {
        canWait: true,
        canAssign: true,
        canResolve: true,
        canWorklog: true,
        canUpdateResolutionContent: true,
        canCancel: true,
      },
      onChangeStatus: jest.fn(),
      onSubmitAssignment: jest.fn(),
      onResolve: jest.fn(),
      onWorklog: jest.fn(),
      onUpdateResolutionContent: jest.fn(),
      onCancel: jest.fn(),
    }));

    await act(async () => {
      await Promise.resolve();
    });

    const directLabels = renderer.root.findAllByType("button")
      .filter((button) => button.props.variant === "full")
      .map((button) => button.props.label);
    expect(directLabels).toEqual([
      "Tạm dừng phiếu",
      "Cập nhật phân bổ",
      "Hoàn tất xử lý",
    ]);

    act(() => getMenuItem(renderer, "assign")?.onClick());
    act(() => getMenuItem(renderer, "apply-customization")?.onClick());

    expect(renderer.root.findAllByType("button")
      .filter((button) => button.props.variant === "full")
      .map((button) => button.props.label)).toEqual([
      "Tạm dừng phiếu",
      "Hoàn tất xử lý",
      ]);
  });

  it.each([
    ["mobile", 375, true],
    ["tablet", 900, false],
    ["desktop", 1280, false],
  ])("shows every available action directly without customization at %s width", (_viewport, width, isMobile) => {
    setViewportWidth(width);
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, status: "Cancelled" },
      availableStatuses: [],
      capabilities: { canReopen: true },
      onReopen: jest.fn(),
    }));
    expect(renderer.root.findAllByType("default-button")).toHaveLength(0);
    expect(mockRegisteredMobileActions.map((action) => action.label)).toEqual(["Mở lại phiếu"]);
    expect(renderer.root.findAllByType("button").filter((button) => button.props.label === "Mở lại phiếu"))
      .toHaveLength(isMobile ? 0 : 1);
    act(() => renderer.unmount());
  });

  it.each([
    ["mobile", 375, true],
    ["tablet", 900, false],
    ["desktop", 1280, false],
  ])("shows one pause action for a pending approval at %s width", (_viewport, width, isMobile) => {
    setViewportWidth(width);
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: {
        ...ticket,
        slaSnapshot: {
          state: "OnTrack",
          pauseRequest: {
            status: "PendingApproval",
            waitingReason: "Customer",
            reason: "Chờ khách hàng",
            requestedBy: "agent@ctin.vn",
            requestedAt: new Date("2026-10-06T09:00:00Z"),
          },
        },
      },
      availableStatuses: ["Waiting"],
      capabilities: { canWait: true, canApprovePause: true },
      onApproveWaiting: jest.fn(),
      onChangeStatus: jest.fn(),
    }));
    const labels = isMobile
      ? mockRegisteredMobileActions.map((action) => action.label)
      : renderer.root.findAllByType("button").map((button) => button.props.label);
    expect(labels.filter((label) => label === "Tạm dừng phiếu")).toHaveLength(1);
    expect(labels).not.toContain("Duyệt chuyển sang chờ");
    act(() => renderer.unmount());
  });

  it.each([2, 3])("shows all %i available actions without a customization menu", (count) => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: [],
      capabilities: { canAssign: true, canResolve: true, canWorklog: true },
      onSubmitAssignment: jest.fn(),
      onResolve: jest.fn(),
      onWorklog: count === 3 ? jest.fn() : undefined,
    }));
    expect(renderer.root.findAllByType("button").filter((button) => button.props.variant === "full"))
      .toHaveLength(count);
    expect(renderer.root.findAllByType("default-button")).toHaveLength(0);
    act(() => renderer.unmount());
  });

  it.each([
    ["mobile", 375, true],
    ["tablet", 900, false],
    ["desktop", 1280, false],
  ])("moves selected actions into the floating menu only at the %s breakpoint", async (_viewport, width, isMobile) => {
    setViewportWidth(width);
    const onBack = jest.fn();
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, assigneeEmail: "agent@ctin.vn" },
      availableStatuses: ["Waiting"],
      capabilities: { canWait: true, canAssign: true, canResolve: true, canWorklog: true },
      onChangeStatus: jest.fn(),
      onSubmitAssignment: jest.fn(),
      onResolve: jest.fn(),
      onWorklog: jest.fn(),
      onBack,
    }));

    await act(async () => {
      await Promise.resolve();
    });

    const directLabels = renderer.root.findAllByType("button")
      .filter((button) => button.props.variant === "full")
      .map((button) => button.props.label);
    expect(directLabels).toEqual(isMobile
      ? []
      : ["Tạm dừng phiếu", "Cập nhật phân bổ", "Hoàn tất xử lý"]);
    expect(mockRegisteredMobileActions.map((action) => action.label)).toEqual([
      "Quay lại danh sách",
      "Tùy chỉnh thao tác",
      "Tạm dừng phiếu",
      "Cập nhật phân bổ",
      "Hoàn tất xử lý",
    ]);
    if (isMobile) {
      expect(renderer.root.findAllByType("default-button")).toHaveLength(0);
      act(() => mockRegisteredMobileActions[1].onInvoke());
      expect(renderer.root.findByType("side-panel").props.title).toBe("Tùy chỉnh thao tác");
      expect(renderer.root.findAllByType("checkbox").length).toBeGreaterThan(0);
      expect(renderer.root.findByType("primary-button").props.text).toBe("Áp dụng");
    } else {
      expect(getMenuItems(renderer).length).toBeGreaterThan(0);
    }
  });

  it("keeps manual SLA milestone recording as a ticket action", () => {
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: [],
      capabilities: { canMilestone: true },
      onMilestone: jest.fn(),
    }));

    expect(getMenuItem(renderer, "milestone")?.text).toBe("Ghi nhận mốc SLA");
    expect(renderer.root.findAllByType("button").some((button) => button.props.iconName === "Clock")).toBe(true);
  });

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

    act(() => getMenuItem(renderer, "worklog")?.onClick());
    act(() => getMenuItem(renderer, "apply-customization")?.onClick());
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

    expect(getMenuItem(renderer, "triage")?.text).toBe("Điều chỉnh phân loại");
    act(() => getMenuItem(renderer, "triage")?.onClick());
    act(() => getMenuItem(renderer, "apply-customization")?.onClick());
    const triageButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Tag");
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

    expect(renderer.root.findAllByType("button").some((button) => button.props.iconName === "Sync")).toBe(true);
    act(() => getMenuItem(renderer, "apply-customization")?.onClick());
    const statusButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Sync");
    expect(getMenuItem(renderer, "cancel")).toBeDefined();
    await act(async () => statusButton?.props.onClick());

    const statusDropdowns = renderer.root.findAll((node) => String(node.type) === "dropdown-field");
    expect(statusDropdowns.find((field) => field.props.label === "Trạng thái tiếp theo")).toBeUndefined();
    const waitingReason = statusDropdowns.find((field) => field.props.label === "Lý do tạm dừng");
    expect(waitingReason?.props.options).toHaveLength(4);
    act(() => waitingReason?.props.onChange("Customer"));
    const waitButtons = renderer.root.findAllByType("button").filter((button) => button.props.label === "Gửi yêu cầu tạm dừng phiếu");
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

    act(() => getMenuItem(assigned, "apply-customization")?.onClick());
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

    expect(getMenuItem(renderer, "status")).toBeUndefined();
  });

  it("exposes scope correction only for an OutOfScope ticket with the existing update permission", () => {
    const onCorrectScope = jest.fn();
    const inScope = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, scopeStatus: "InScope", scopeResolutionState: "Matched" },
      availableStatuses: [],
      capabilities: { canCorrectScope: true },
      onCorrectScope,
    }));
    expect(getMenuItem(inScope, "correctScope")).toBeUndefined();

    const outOfScope = create(React.createElement(TicketWorkflowActions, {
      ticket: { ...ticket, scopeStatus: "OutOfScope", scopeResolutionState: "OutOfScope", version: '"3"' },
      availableStatuses: [],
      capabilities: { canCorrectScope: true },
      onCorrectScope,
    }));
    expect(getMenuItem(outOfScope, "correctScope")).toBeDefined();

    for (const status of ["Resolved", "Closed", "Cancelled"] as const) {
      const terminal = create(React.createElement(TicketWorkflowActions, {
        ticket: { ...ticket, status, scopeStatus: "OutOfScope", scopeResolutionState: "OutOfScope" },
        availableStatuses: [],
        capabilities: { canCorrectScope: true },
        onCorrectScope,
      }));
      expect(getMenuItem(terminal, "correctScope")).toBeUndefined();
    }
  });

  it("opens both update-information forms for an OutOfScope ticket", async () => {
    const onSubmitAssignment = jest.fn();
    const onCorrectScope = jest.fn();
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 11, label: "Khách hàng A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 21, label: "Dự án A", customerId: 11 }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      loadTeamMembers: jest.fn().mockResolvedValue([]),
      loadRoutingTaxonomy: jest.fn().mockResolvedValue({ domains: [], specializations: [], technologies: [] }),
    };
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: {
        ...ticket,
        status: "Assigned",
        assigneeEmail: "agent@ctin.vn",
        scopeStatus: "OutOfScope",
        scopeResolutionState: "OutOfScope",
      },
      availableStatuses: [],
      capabilities: { canAssign: true, canCorrectScope: true },
      catalogAdapter: catalogAdapter as any,
      onSubmitAssignment,
      onCorrectScope,
    }));

    expect(getMenuItem(renderer, "assign")?.text).toBe("Cập nhật thông tin");
    expect(getMenuItem(renderer, "correctScope")).toBeUndefined();

    const groupedButton = renderer.root.findAllByType("button")
      .find((button) => button.props.label === "Cập nhật thông tin");
    await act(async () => groupedButton?.props.onClick());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const fieldLabels = renderer.root
      .findAll((node) => String(node.type) === "dropdown-field")
      .map((field) => field.props.label);
    expect(fieldLabels).toEqual(expect.arrayContaining([
      "Khách hàng",
      "Dự án",
      "Lĩnh vực",
    ]));
    expect(renderer.root.findAllByType("input").some((field) => field.props.label === "Lý do hiệu chỉnh")).toBe(true);
    const sidePanel = renderer.root.findByType("side-panel");
    expect(sidePanel.findAllByType("button").filter((button) => button.props.label === "Cập nhật thông tin")).toHaveLength(1);
    expect(onSubmitAssignment).not.toHaveBeenCalled();
    expect(onCorrectScope).not.toHaveBeenCalled();
  });

  it("keeps only the assignment form for an in-scope ticket", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      loadTeamMembers: jest.fn().mockResolvedValue([]),
      loadRoutingTaxonomy: jest.fn().mockResolvedValue({ domains: [], specializations: [], technologies: [] }),
    };
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket: {
        ...ticket,
        status: "Assigned",
        assigneeEmail: "agent@ctin.vn",
        scopeStatus: "InScope",
        scopeResolutionState: "Matched",
      },
      availableStatuses: [],
      capabilities: { canAssign: true, canCorrectScope: true },
      catalogAdapter: catalogAdapter as any,
      onSubmitAssignment: jest.fn(),
      onCorrectScope: jest.fn(),
    }));

    expect(getMenuItem(renderer, "assign")?.text).toBe("Cập nhật phân bổ");
    expect(getMenuItem(renderer, "correctScope")).toBeUndefined();

    const assignButton = renderer.root.findAllByType("button")
      .find((button) => button.props.label === "Cập nhật phân bổ");
    await act(async () => {
      assignButton?.props.onClick();
      await Promise.resolve();
      await Promise.resolve();
    });

    const fieldLabels = renderer.root
      .findAll((node) => String(node.type) === "dropdown-field")
      .map((field) => field.props.label);
    expect(fieldLabels).toContain("Lĩnh vực");
    expect(fieldLabels).not.toContain("Khách hàng");
    expect(renderer.root.findAllByType("input").some((field) => field.props.label === "Lý do hiệu chỉnh")).toBe(false);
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

    expect(getMenuItem(renderer, "editMetadata")).toBeDefined();

    // Standalone "Hiệu chỉnh phạm vi" must be hidden at New
    expect(getMenuItem(renderer, "correctScope")).toBeUndefined();

    // Click to open panel
    act(() => getMenuItem(renderer, "editMetadata")?.onClick());
    act(() => getMenuItem(renderer, "apply-customization")?.onClick());
    const editMetadataButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Edit");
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

    expect(getMenuItem(renderer, "editMetadata")).toBeUndefined();

    const triageTicket: ITicket = {
      ...ticket,
      status: "Triaged",
    };
    const triageRenderer = create(React.createElement(TicketWorkflowActions, {
      ticket: triageTicket,
      availableStatuses: [],
      onUpdateMetadata,
    }));
    expect(getMenuItem(triageRenderer, "editMetadata")).toBeDefined();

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
    expect(getMenuItem(assignedRenderer, "editMetadata")).toBeDefined();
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
