import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core", () => ({
  ListEmptyState: () => null,
}));
jest.mock("@core/ui/SidePanel", () => {
  const ReactRenderer = require("react");
  return {
    SidePanel: (props: any) => props.isOpen
      ? ReactRenderer.createElement("side-panel", props, props.children)
      : null,
  };
});
jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return { InlineAlert: (props: any) => ReactRenderer.createElement("inline-alert", props) };
});
jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return { DropdownField: (props: any) => ReactRenderer.createElement("select", props) };
});
jest.mock("@core/ui/SearchBox", () => {
  const ReactRenderer = require("react");
  return { SearchBox: (props: any) => ReactRenderer.createElement("input", props) };
});
jest.mock("@core/ui/page/PageLayout", () => {
  const ReactRenderer = require("react");
  return { PageLayout: (props: any) => ReactRenderer.createElement("page-layout", props, props.children) };
});
jest.mock("@core/ui/page/PageState", () => {
  const ReactRenderer = require("react");
  return { PageState: (props: any) => ReactRenderer.createElement("page-state", props) };
});
jest.mock("@core/hooks", () => ({
  useIsMobile: jest.fn(() => false),
}));
jest.mock("@features/tickets/components/TicketQueue/TicketQueue", () => {
  const ReactRenderer = require("react");
  return {
    TicketQueue: (props: any) => ReactRenderer.createElement(
      "ticket-queue",
      { ...props, "data-component": "ticket-queue" },
      props.items.map((ticket: any) => ReactRenderer.createElement(
        "span",
        { key: ticket.id, "data-ticket-summary": ticket.ticketNumber },
        ticket.summary,
      )),
    ),
  };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketActionPanel", () => {
  const ReactRenderer = require("react");
  return { TicketActionPanel: (props: any) => ReactRenderer.createElement("ticket-action-panel", { ...props, "data-component": "ticket-action-panel" }) };
});

import { Tickets } from "@features/tickets/components/Tickets/Tickets";
import { TicketFilterChips } from "@features/tickets/components/Tickets/TicketFilterChips";
import type { ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";
import { useIsMobile } from "@core/hooks";

const tickets: readonly ITicketQueueItem[] = [
  {
    id: 1,
    ticketNumber: "TSS-0012",
    source: "Portal",
    status: "New",
    region: "North",
    summary: "Không truy cập được hệ thống",
    requesterEmail: "requester@ctin.vn",
    assigneeEmail: "engineer@ctin.vn",
    priority: "P2",
    ticketType: "Incident",
    slaState: "AtRisk",
    slaElapsedPercent: 80,
  },
];

describe("Tickets", () => {
  beforeEach(() => {
    (useIsMobile as jest.Mock).mockReturnValue(false);
  });

  it("uses the same technical-support-ticket terminology as the sidebar", () => {
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        items: tickets,
        canCreateTicket: true,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    const layout = renderer.root.findByProps({
      title: "Phiếu hỗ trợ kỹ thuật",
    });
    expect(layout.props.title).toBe("Phiếu hỗ trợ kỹ thuật");
    const actions = create(layout.props.actions);
    expect(actions.root.findByProps({ label: "Tạo phiếu" }))
      .toBeDefined();
    expect(renderer.root.findByProps({
      "aria-label": "Danh sách phiếu hỗ trợ kỹ thuật",
    })).toBeDefined();
    actions.unmount();
    renderer.unmount();
  });

  it("provides a searchable workspace and delegates queue navigation", async () => {
    const onQueueChange = jest.fn();
    const onServerFiltersChange = jest.fn();
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        items: tickets,
        onQueueChange,
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
        onServerFiltersChange,
      }),
    );

    const searchBox = renderer.root.findAll(
      (node) => typeof node.props?.placeholder === "string" && node.props.placeholder.includes("serial"),
    )[0];
    await act(async () => {
      searchBox.props.onChange("TSS-0012");
    });

    await act(async () => {
      renderer.root.findByProps({ label: "Mức ưu tiên" }).props.onChange("P2");
    });

    await act(async () => {
      renderer.root.findByProps({ id: "all-tickets-tab" }).props.onClick();
    });

    expect(renderer.root.findByProps({ "data-ticket-summary": "TSS-0012" }).children).toContain("Không truy cập được hệ thống");
    expect(onQueueChange).toHaveBeenCalledWith("all");
    expect(onServerFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ search: "TSS-0012", priority: "P2" }));
  });

  it("renders the requested seven ticket categories", () => {
    const renderer = create(
      React.createElement(Tickets, {
        queue: "all",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    const tabs = [
      ["all-tickets-tab", "Tất cả"],
      ["my-tickets-tab", "Phiếu của tôi"],
      ["in-progress-tab", "Đang xử lý"],
      ["resolved-tab", "Đã xử lý"],
      ["waiting-tab", "Đang chờ"],
      ["cancelled-tab", "Đã huỷ"],
      ["closed-tab", "Đã đóng"],
    ];
    tabs.forEach(([id, label]) => {
      expect(renderer.root.findByProps({ id }).children[0]).toBe(label);
    });
    renderer.unmount();
  });

  it("publishes canonical PendingApproval and Cancelled status filters", async () => {
    const onServerFiltersChange = jest.fn();
    const renderer = create(
      React.createElement(Tickets, {
        queue: "all",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
        onServerFiltersChange,
      }),
    );

    const statusField = renderer.root.findByProps({ label: "Trạng thái" });
    expect(statusField.props.options).toEqual(expect.arrayContaining([
      { value: "pending", label: "Chờ phê duyệt" },
      { value: "cancelled", label: "Đã hủy" },
    ]));

    await act(async () => {
      statusField.props.onChange("cancelled");
    });
    expect(onServerFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ status: "Cancelled" }));

    await act(async () => {
      statusField.props.onChange("pending");
    });
    expect(onServerFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ status: "PendingApproval" }));
    renderer.unmount();
  });

  it("uses Vietnamese labels while retaining canonical Ticket Type filter values", () => {
    const renderer = create(
      React.createElement(Tickets, {
        queue: "all",
        isLoading: false,
        items: [
          ...tickets,
          { ...tickets[0], id: 2, ticketNumber: "TSS-0013", ticketType: "Software" },
          { ...tickets[0], id: 3, ticketNumber: "TSS-0014", ticketType: "Service Request" },
        ],
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
        isMoreFiltersOpen: true,
      }),
    );

    expect(renderer.root.findByProps({ label: "Loại phiếu yêu cầu" }).props.options).toEqual(expect.arrayContaining([
      { value: "Incident", label: "Sự cố" },
      { value: "Software", label: "Phần mềm" },
      { value: "Service Request", label: "Dịch vụ" },
    ]));
    renderer.unmount();
  });

  it("shows a Vietnamese Ticket Type chip while publishing the canonical filter value", async () => {
    const onServerFiltersChange = jest.fn();
    const renderer = create(
      React.createElement(Tickets, {
        queue: "all",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
        onServerFiltersChange,
        isMoreFiltersOpen: true,
      }),
    );

    const ticketTypeField = renderer.root.findByProps({ label: "Loại phiếu yêu cầu" });
    await act(async () => { ticketTypeField.props.onChange("Software"); });
    await act(async () => { renderer.root.findByProps({ label: "Áp dụng bộ lọc" }).props.onClick(); });

    expect(renderer.root.findByType(TicketFilterChips).props.chips).toEqual(expect.arrayContaining([
      { id: "ticketType", label: "Loại phiếu: Phần mềm", onRemove: expect.any(Function) },
    ]));
    expect(onServerFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ ticketType: "Software" }));
    renderer.unmount();
  });

  it("publishes the Khu vực filter and exposes a removable chip", async () => {
    const onServerFiltersChange = jest.fn();
    const renderer = create(
      React.createElement(Tickets, {
        queue: "all",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
        onServerFiltersChange,
        isMoreFiltersOpen: true,
      }),
    );

    const regionField = renderer.root.findByProps({ label: "Khu vực" });
    expect(regionField.props.options).toEqual(expect.arrayContaining([
      { value: "Miền Bắc", label: "Miền Bắc" },
      { value: "Miền Trung", label: "Miền Trung" },
      { value: "Miền Nam", label: "Miền Nam" },
    ]));
    await act(async () => { regionField.props.onChange("Miền Trung"); });
    await act(async () => { renderer.root.findByProps({ label: "Áp dụng bộ lọc" }).props.onClick(); });

    expect(onServerFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ region: "Miền Trung" }));
    expect(renderer.root.findByType(TicketFilterChips).props.chips).toEqual(expect.arrayContaining([
      { id: "region", label: "Khu vực: Miền Trung", onRemove: expect.any(Function) },
    ]));
    renderer.unmount();
  });

  it("groups priority and status quick filters beside the advanced filter action", () => {
    const renderer = create(
      React.createElement(Tickets, {
        queue: "all",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    const quickFilters = renderer.root.findByProps({
      "aria-label": "Bộ lọc nhanh",
    });
    expect(quickFilters.findByProps({ label: "Mức ưu tiên" })).toBeDefined();
    expect(quickFilters.findByProps({ label: "Trạng thái" })).toBeDefined();
    const advancedFilterButton = quickFilters.findByProps({ label: "Bộ lọc nâng cao" });
    expect(advancedFilterButton).toBeDefined();
    expect(advancedFilterButton.props.className).toBe("quickFilterButton");
    renderer.unmount();
  });

  it("renders the advanced filter SidePanel with wide preset and allowFullscreen on desktop", () => {
    (useIsMobile as jest.Mock).mockReturnValue(false);
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
        isMoreFiltersOpen: true,
      }),
    );

    const sidePanel = renderer.root.findByType("side-panel");
    expect(sidePanel.props.width).toBe("wide");
    expect(sidePanel.props.allowFullscreen).toBe(true);
    renderer.unmount();
  });

  it("renders the advanced filter SidePanel with medium preset on tablet", () => {
    (useIsMobile as jest.Mock).mockImplementation((bp?: number) => bp === 1024);
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
        isMoreFiltersOpen: true,
      }),
    );

    const sidePanel = renderer.root.findByType("side-panel");
    expect(sidePanel.props.width).toBe("medium");
    renderer.unmount();
  });

  it("opens a workflow action immediately and accepts a newer Ticket version from the queue", async () => {
    const onRetry = jest.fn();
    const firstVersion = [{ ...tickets[0], version: '\"3\"', status: "InProgress" as const }];
    const latestVersion = [{ ...tickets[0], version: '\"4\"', status: "InProgress" as const }];
    const props = {
      queue: "active" as const,
      isLoading: false,
      onQueueChange: jest.fn(),
      onOpenTicket: jest.fn(),
      onCreateTicket: jest.fn(),
      onRetry,
    };
    const renderer = create(React.createElement(Tickets, { ...props, items: firstVersion }));

    await act(async () => {
      renderer.root.findByProps({ "data-component": "ticket-queue" }).props.onActionTicket(firstVersion[0], "resolve");
    });

    expect(onRetry).not.toHaveBeenCalled();
    expect(renderer.root.findByProps({ "data-component": "ticket-action-panel" }).props.ticket.version).toBe('\"3\"');

    await act(async () => {
      renderer.update(React.createElement(Tickets, { ...props, items: latestVersion }));
    });

    expect(renderer.root.findByProps({ "data-component": "ticket-action-panel" }).props.ticket.version).toBe('\"4\"');
  });

  it("opens the action panel before background action-context hydration completes", async () => {
    let release!: (ticket: ITicketQueueItem | undefined) => void;
    const firstVersion = [{ ...tickets[0], version: '\"3\"', status: "InProgress" as const }];
    const latestVersion = [{ ...tickets[0], version: '\"4\"', status: "InProgress" as const }];
    const loadTicketForAction = jest.fn((_ticketId: number) => new Promise<ITicketQueueItem | undefined>((resolve) => {
      release = resolve;
    }));
    const renderer = create(React.createElement(Tickets, {
      queue: "active",
      isLoading: false,
      items: firstVersion,
      loadTicketForAction,
      onQueueChange: jest.fn(),
      onOpenTicket: jest.fn(),
      onCreateTicket: jest.fn(),
    }));
    const queue = renderer.root.findByProps({ "data-component": "ticket-queue" });

    await act(async () => { queue.props.onActionTicket(firstVersion[0], "resolve"); });
    const panel = renderer.root.findByProps({ "data-component": "ticket-action-panel" });
    expect(panel.props.isOpen).toBe(true);
    expect(panel.props.isActionContextLoading).toBe(true);
    expect(panel.props.ticket.version).toBe('\"3\"');
    expect(loadTicketForAction).toHaveBeenCalledWith(1);

    await act(async () => { release(latestVersion[0]); });
    expect(panel.props.isActionContextLoading).toBe(false);
    expect(panel.props.ticket.version).toBe('\"4\"');
    renderer.unmount();
  });

  it("runs Start directly from the queue and suppresses duplicate submissions", async () => {
    let release: (() => void) | undefined;
    const onChangeStatus = jest.fn(() => new Promise<void>((resolve) => { release = resolve; }));
    const assigned = {
      ...tickets[0],
      status: "Assigned" as const,
      assignedTeamId: 3,
      assigneeEmail: "agent@ctin.vn",
      version: '\"8\"',
      workflowCapabilities: { canWork: true },
    };
    const renderer = create(React.createElement(Tickets, {
      queue: "active",
      isLoading: false,
      items: [assigned],
      actionPanelProps: { onChangeStatus },
      onQueueChange: jest.fn(),
      onOpenTicket: jest.fn(),
      onCreateTicket: jest.fn(),
    }));
    const queue = renderer.root.findByProps({ "data-component": "ticket-queue" });

    await act(async () => {
      queue.props.onActionTicket(assigned, "status");
      queue.props.onActionTicket(assigned, "status");
      await Promise.resolve();
    });
    expect(onChangeStatus).toHaveBeenCalledTimes(1);
    expect(onChangeStatus).toHaveBeenCalledWith(assigned.id, "InProgress", undefined, undefined, '\"8\"');
    expect(renderer.root.findByProps({ "data-component": "ticket-action-panel" }).props.isOpen).toBe(false);

    await act(async () => {
      release?.();
      await Promise.resolve();
    });
  });

  it("allows switching queues via mobile dropdown selector", async () => {
    const onQueueChange = jest.fn();
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        items: tickets,
        onQueueChange,
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    const queueDropdown = renderer.root.findByProps({ label: "Danh mục" });
    expect(queueDropdown).toBeDefined();
    await act(async () => {
      queueDropdown.props.onChange("closed");
    });
    expect(onQueueChange).toHaveBeenCalledWith("closed");
    renderer.unmount();
  });

  it("renders both refresh and create action buttons in header actions", () => {
    const onRetry = jest.fn();
    const onCreateTicket = jest.fn();
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        items: tickets,
        canCreateTicket: true,
        lastRefreshedAt: new Date("2026-08-20T08:56:36"),
        onRetry,
        onCreateTicket,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
      }),
    );

    const layout = renderer.root.findByProps({ title: "Phiếu hỗ trợ kỹ thuật" });
    const actions = create(layout.props.actions);
    const refreshBtn = actions.root.findByProps({ label: "Làm mới" });
    const createBtn = actions.root.findByProps({ label: "Tạo phiếu" });
    expect(refreshBtn).toBeDefined();
    expect(createBtn).toBeDefined();

    act(() => {
      refreshBtn.props.onClick();
      createBtn.props.onClick();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onCreateTicket).toHaveBeenCalledTimes(1);

    actions.unmount();
    renderer.unmount();
  });

  it("moves the advanced filter action to the mobile action launcher", () => {
    (useIsMobile as jest.Mock).mockReturnValue(true);
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        items: tickets,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    expect(renderer.root.findAllByProps({ label: "Bộ lọc nâng cao" })).toHaveLength(0);
    renderer.unmount();
  });

  it("renders full-page loading state during initial load instead of empty cards", () => {
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: true,
        isCountLoading: true,
        items: [],
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    const pageState = renderer.root.findByProps({ kind: "loading" });
    expect(pageState).toBeDefined();
    expect(pageState.props.message).toBe("Đang tải dữ liệu phiếu hỗ trợ kỹ thuật...");
    // Should NOT render metrics or content while initial loading
    expect(renderer.root.findAllByProps({ "aria-label": "Tổng quan phiếu yêu cầu" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "aria-label": "Danh sách phiếu hỗ trợ kỹ thuật" })).toHaveLength(0);
    renderer.unmount();
  });

  it("renders full-page error state during initial load failure", () => {
    const onRetry = jest.fn();
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        isCountLoading: false,
        items: [],
        error: "Không thể kết nối máy chủ",
        onRetry,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    const pageState = renderer.root.findByProps({ kind: "error" });
    expect(pageState).toBeDefined();
    expect(pageState.props.message).toBe("Không thể kết nối máy chủ");
    expect(pageState.props.action?.label).toBe("Thử lại");
    renderer.unmount();
  });

  it("renders inline alert inside alertWrapper with tableAlert styling when data quality issue is present", () => {
    const renderer = create(
      React.createElement(Tickets, {
        queue: "active",
        isLoading: false,
        isCountLoading: false,
        items: tickets,
        dataQualityIssueCount: 2,
        onQueueChange: jest.fn(),
        onOpenTicket: jest.fn(),
        onCreateTicket: jest.fn(),
      }),
    );

    const alert = renderer.root.findByProps({ type: "warning" });
    expect(alert).toBeDefined();
    expect(alert.props.className).toBe("tableAlert");
    const parent = alert.parent;
    expect(parent?.props.className).toBe("alertWrapper");
    renderer.unmount();
  });
});
