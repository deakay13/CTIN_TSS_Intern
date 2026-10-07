import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core", () => ({
  ListEmptyState: () => null,
}));
jest.mock("@fluentui/react/lib/Icon", () => ({ Icon: () => null }));
jest.mock("@fluentui/react/lib/Button", () => {
  const ReactRenderer = require("react");
  return { IconButton: (props: any) => ReactRenderer.createElement("icon-button", { ...props, "data-component": "icon-button" }) };
});
jest.mock("@fluentui/react/lib/ContextualMenu", () => ({ ContextualMenuItemType: { Divider: 0 }, DirectionalHint: { bottomRightEdge: 0 } }));
jest.mock("@core/ui/table/DataTable", () => {
  const ReactRenderer = require("react");
  return {
    __esModule: true,
    default: (props: any) => ReactRenderer.createElement(
      "data-table",
      null,
      props.items.map((item: any) => ReactRenderer.createElement(
        "div",
        { key: item.id, "data-item-id": item.id, onClick: () => props.onRowClick?.(item) },
        props.columns.map((column: any) => ReactRenderer.createElement(
          ReactRenderer.Fragment,
          { key: column.id },
          column.render(item),
        )),
      )),
    ),
  };
});
jest.mock("@core/ui/pagination", () => {
  const ReactRenderer = require("react");
  return {
    PaginationControls: (props: any) => ReactRenderer.createElement(
      "pagination-controls",
      { ...props, "data-component": "pagination-controls" },
    ),
  };
});

import { TicketQueue } from "@features/tickets/components/TicketQueue/TicketQueue";
import { getTicketStatusPresentation } from "@features/tickets/components/ticketStatusPresentation";
import type { ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";

const ticket: ITicketQueueItem = {
  id: 1,
  ticketNumber: "TSS-0001",
  source: "Portal",
  status: "New",
  region: "North",
  summary: "Mất kết nối",
  requesterEmail: "requester@ctin.vn",
  slaState: "AtRisk",
  slaElapsedPercent: 80,
};

describe("TicketQueue", () => {
  it("uses the shared core cursor pagination contract", () => {
    const onNextPage = jest.fn();
    const onPreviousPage = jest.fn();
    const onPageSizeChange = jest.fn();
    const renderer = create(React.createElement(TicketQueue, {
      currentPage: 2,
      hasNextPage: true,
      isLoading: false,
      items: [ticket],
      onNextPage,
      onOpenTicket: jest.fn(),
      onPageSizeChange,
      onPreviousPage,
      pageSize: 10,
      totalItems: 511,
    }));
    const pagination = renderer.root.findByProps({ "data-component": "pagination-controls" });

    expect(pagination.props).toEqual(expect.objectContaining({
      mode: "cursor",
      canNext: true,
      canPrevious: true,
      currentPage: 2,
      pageItemCount: 1,
      pageSize: 10,
      totalItems: 511,
      unit: "phiếu",
    }));
    pagination.props.onNext();
    pagination.props.onPrevious();
    pagination.props.onPageSizeChange(20);
    expect(onNextPage).toHaveBeenCalledTimes(1);
    expect(onPreviousPage).toHaveBeenCalledTimes(1);
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });
  it("renders exactly the server page without slicing it again", () => {
    const items = Array.from({ length: 12 }, (_, index) => ({
      ...ticket,
      id: index + 1,
      ticketNumber: `TSS-${String(index + 1).padStart(4, "0")}`,
    }));
    const renderer = create(React.createElement(TicketQueue, {
      isLoading: false,
      items,
      onOpenTicket: jest.fn(),
    }));

    expect(renderer.root.findAll((node) => node.props["data-item-id"] !== undefined)).toHaveLength(12);
  });

  it("renders the typed ticket summary and opens a ticket only from the ticket number link", () => {
    const onOpenTicket = jest.fn();
    const renderer = create(
      React.createElement(TicketQueue, {
        isLoading: false,
        items: [ticket],
        onOpenTicket,
      }),
    );

    expect(renderer.root.findByProps({ "data-ticket-summary": "TSS-0001" }).children).toContain("Mất kết nối");
    renderer.root.findByProps({ "data-item-id": 1 }).props.onClick();
    expect(onOpenTicket).not.toHaveBeenCalled();

    const ticketNumberLink = renderer.root.findByProps({ "aria-label": "Mở chi tiết TSS-0001" });
    ticketNumberLink.props.onClick({ stopPropagation: jest.fn() });
    expect(onOpenTicket).toHaveBeenCalledWith(ticket);
  });

  it("does not expose an internal project id when the project snapshot cannot be resolved", () => {
    const renderer = create(
      React.createElement(TicketQueue, {
        isLoading: false,
        items: [{
          ...ticket,
          supportProjectId: 69,
          projectSnapshot: { id: 69 },
        }],
        onOpenTicket: jest.fn(),
      }),
    );

    const labels = renderer.root.findAllByType("span").flatMap((node) => node.children);
    expect(labels).toContain("Chưa xác định");
    expect(labels).not.toContain("Dự án #69");
  });

  it("renders canonical Ticket statuses with Vietnamese labels", () => {
    const renderer = create(
      React.createElement(TicketQueue, {
        isLoading: false,
        items: [
          { ...ticket, id: 1, status: "New" },
          { ...ticket, id: 2, status: "Assigned" },
          { ...ticket, id: 3, status: "PendingApproval" as ITicketQueueItem["status"] },
          { ...ticket, id: 4, status: "Resolved" },
          { ...ticket, id: 5, status: "Closed" },
        ],
        onOpenTicket: jest.fn(),
      }),
    );

    const labels = renderer.root.findAllByType("span").flatMap((node) => node.children);
    expect(labels).toEqual(expect.arrayContaining([
      "Mới",
      "Đã phân công",
      "Chờ phê duyệt",
      "Đã xử lý",
      "Đã đóng",
    ]));
    expect(getTicketStatusPresentation("New")).toEqual({ label: "Mới", tone: "success" });
    expect(getTicketStatusPresentation("Cancelled")).toEqual({ label: "Đã hủy", tone: "danger" });
  });

  it("shows an SLA configuration failure on the affected ticket instead of a healthy SLA state", () => {
    const renderer = create(
      React.createElement(TicketQueue, {
        isLoading: false,
        items: [{ ...ticket, slaRelationState: "Invalid", slaRelationMessage: "SLA Definition #10 is not Published.", slaConfigurationError: "SLA Definition #10 is not Published." }],
        onOpenTicket: jest.fn(),
      }),
    );

    expect(renderer.root.findAllByProps({ title: "SLA Definition #10 is not Published." })).toHaveLength(1);
    expect(renderer.root.findAllByType("span").some((node) => node.children.includes("Lỗi liên kết SLA"))).toBe(true);
  });

  it("distinguishes a missing SLA row from an unavailable SLA query", () => {
    const renderer = create(
      React.createElement(TicketQueue, {
        isLoading: false,
        items: [
          { ...ticket, id: 1, slaState: undefined, slaRelationState: "Missing" },
          { ...ticket, id: 2, slaState: undefined, slaRelationState: "Unavailable", slaRelationMessage: "HTTP 503" },
        ],
        onOpenTicket: jest.fn(),
      }),
    );

    const labels = renderer.root.findAllByType("span").flatMap((node) => node.children);
    expect(labels).toContain("Chưa khởi tạo SLA");
    expect(labels).toContain("Không thể kiểm tra SLA");
  });

  it("uses shared semantic states for loading, error, and empty queues", () => {
    const loading = create(React.createElement(TicketQueue, { isLoading: true, items: [], onOpenTicket: jest.fn() }));
    const error = create(React.createElement(TicketQueue, { isLoading: false, error: "Không thể tải", items: [], onOpenTicket: jest.fn() }));
    const empty = create(React.createElement(TicketQueue, { isLoading: false, items: [], onOpenTicket: jest.fn() }));

    expect(loading.root.findAll((node) => node.props.label === "Đang tải danh sách phiếu yêu cầu...")).not.toHaveLength(0);

    expect(error.root.findByProps({ role: "alert" }).findByType("p").children).toContain("Không thể tải");
    expect(empty.root.findByProps({ role: "status" }).findByType("p").children).toContain("Hiện chưa có phiếu yêu cầu nào trong danh sách.");
  });

  it("only exposes workflow actions valid for the current Ticket status", () => {
    const assigned = create(React.createElement(TicketQueue, {
      availableActions: { assign: true, close: true, status: true },
      isLoading: false,
      items: [{
        ...ticket,
        status: "Assigned",
        assignedTeamId: 1,
        assigneeEmail: "agent@ctin.vn",
        workflowCapabilities: { canAssign: true, canWork: true, canClose: true },
      }],
      onOpenTicket: jest.fn(),
      onActionTicket: jest.fn(),
    }));
    const assignedMenu = assigned.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items;
    const assignedKeys = assignedMenu.map((item: { key: string }) => item.key);
    expect(assigned.root.findByProps({ "data-component": "icon-button" }).props.iconProps.iconName).toBe("MoreVertical");
    expect(assigned.root.findByProps({ "data-component": "icon-button" }).props.className).toBe("overflowActionButton");
    expect(assignedKeys).toContain("status");
    expect(assignedMenu.find((item: { key: string }) => item.key === "status").text).toBe("Bắt đầu xử lý");
    expect(assignedKeys).toContain("assign");
    expect(assignedKeys).not.toContain("close");

    const pendingApproval = create(React.createElement(TicketQueue, {
      availableActions: { approve: true, close: true, reject: true },
      isLoading: false,
      items: [{
        ...ticket,
        status: "PendingApproval" as ITicketQueueItem["status"],
        workflowCapabilities: { canApprove: true, canReject: true, canClose: true },
      }],
      onOpenTicket: jest.fn(),
    }));
    const pendingKeys = pendingApproval.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items.map((item: { key: string }) => item.key);
    expect(pendingKeys).toEqual(expect.arrayContaining(["approve", "reject", "detail"]));
    expect(pendingKeys).not.toContain("close");
  });

  it("labels resume and wait actions from the persisted status and RBAC capability", () => {
    const waiting = create(React.createElement(TicketQueue, {
      availableActions: { status: true },
      isLoading: false,
      items: [{
        ...ticket,
        status: "Waiting" as ITicketQueueItem["status"],
        assignedTeamId: 1,
        assigneeEmail: "agent@ctin.vn",
        workflowCapabilities: { canWork: true },
      }],
      onOpenTicket: jest.fn(),
      onActionTicket: jest.fn(),
    }));
    const waitingStatusItem = waiting.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items.find((item: { key: string }) => item.key === "status");
    expect(waitingStatusItem.text).toBe("Tiếp tục xử lý");

    const inProgress = create(React.createElement(TicketQueue, {
      availableActions: { status: true },
      isLoading: false,
      items: [{ ...ticket, status: "InProgress", workflowCapabilities: { canWait: true } }],
      onOpenTicket: jest.fn(),
      onActionTicket: jest.fn(),
    }));
    const waitStatusItem = inProgress.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items.find((item: { key: string }) => item.key === "status");
    expect(waitStatusItem.text).toBe("Tạm dừng phiếu");
  });

  it("shows pause approval on an InProgress Ticket with a pending SLA request", () => {
    const onActionTicket = jest.fn();
    const renderer = create(React.createElement(TicketQueue, {
      availableActions: { waitApproval: true },
      isLoading: false,
      items: [{
        ...ticket,
        status: "InProgress",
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
        workflowCapabilities: { canApprovePause: true },
      }],
      onActionTicket,
      onOpenTicket: jest.fn(),
    }));

    const approval = renderer.root.findByProps({ "data-component": "icon-button" })
      .props.menuProps.items.find((item: { key: string }) => item.key === "waitApproval");
    expect(approval.text).toBe("Tạm dừng phiếu");
    expect(renderer.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items
      .filter((item: { text?: string }) => item.text === "Tạm dừng phiếu")).toHaveLength(1);
    approval.onClick();
    expect(onActionTicket).toHaveBeenCalledWith(expect.objectContaining({ status: "InProgress" }), "waitApproval");
  });

  it("renders every configured action inside the overflow menu, including manual SLA milestone recording", async () => {
    const onActionTicket = jest.fn();
    const actionableTicket: ITicketQueueItem = {
      ...ticket,
      status: "InProgress",
      assignedTeamId: 1,
      assigneeEmail: "agent@ctin.vn",
      workflowCapabilities: {
        canWait: true,
        canResolve: true,
        canClose: true,
        canWorklog: true,
        canUpdateResolutionContent: true,
        canCancel: true,
        canMilestone: true,
      },
    };
    let renderer: ReturnType<typeof create> | undefined;
    await act(async () => {
      renderer = create(React.createElement(TicketQueue, {
        availableActions: {
          status: true,
          resolve: true,
          close: true,
          worklog: true,
          resolutionContent: true,
          cancel: true,
          milestone: true,
        },
        isLoading: false,
        items: [actionableTicket],
        onActionTicket,
        onOpenTicket: jest.fn(),
        renderActionExtension: () => React.createElement("button", { "data-testid": "rma-action" }, "Tạo RMA"),
      }));
      await Promise.resolve();
    });
    if (!renderer) throw new Error("TicketQueue did not render.");

    const menuItems = renderer.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items;
    const menuLabels = menuItems.map((item: { text?: string }) => item.text).filter(Boolean);
    expect(menuLabels).toEqual(expect.arrayContaining([
      "Tạm dừng phiếu",
      "Hoàn tất xử lý",
      "Đóng phiếu yêu cầu",
      "Ghi nhật ký xử lý",
      "Cập nhật nội dung xử lý",
      "Hủy phiếu",
      "Ghi nhận mốc SLA",
    ]));
    expect(renderer.root.findByProps({ "data-testid": "rma-action" })).toBeDefined();

    const worklogItem = menuItems.find((item: { key: string }) => item.key === "worklog");
    worklogItem.onClick();
    expect(onActionTicket).toHaveBeenCalledWith(actionableTicket, "worklog");
  });

  it("uses the detail assignment logic for in-scope and out-of-scope tickets", () => {
    const outOfScope = create(React.createElement(TicketQueue, {
      availableActions: { assign: true, correctScope: true },
      isLoading: false,
      items: [{
        ...ticket,
        status: "Assigned",
        assigneeEmail: "agent@ctin.vn",
        scopeStatus: "OutOfScope",
        scopeResolutionState: "OutOfScope",
        workflowCapabilities: { canAssign: true, canCorrectScope: true },
      }],
      onActionTicket: jest.fn(),
      onOpenTicket: jest.fn(),
    }));
    const outOfScopeMenu = outOfScope.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items;
    expect(outOfScopeMenu.find((item: { key: string }) => item.key === "assign").text).toBe("Cập nhật thông tin");
    expect(outOfScopeMenu.some((item: { key: string }) => item.key === "correctScope")).toBe(false);

    const inScope = create(React.createElement(TicketQueue, {
      availableActions: { assign: true, correctScope: true },
      isLoading: false,
      items: [{
        ...ticket,
        status: "Assigned",
        assigneeEmail: "agent@ctin.vn",
        scopeStatus: "InScope",
        scopeResolutionState: "Matched",
        workflowCapabilities: { canAssign: true, canCorrectScope: true },
      }],
      onActionTicket: jest.fn(),
      onOpenTicket: jest.fn(),
    }));
    const inScopeMenu = inScope.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items;
    expect(inScopeMenu.find((item: { key: string }) => item.key === "assign").text).toBe("Cập nhật phân bổ");
    expect(inScopeMenu.some((item: { key: string }) => item.key === "correctScope")).toBe(false);
  });

  it("renders mobile cards with scope details and direct tap interaction when on mobile", () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = jest.fn().mockImplementation((query) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));

    try {
      const onOpenTicket = jest.fn();
      const onActionTicket = jest.fn();
      const mobileTicket: ITicketQueueItem = {
        ...ticket,
        customerSnapshot: { id: 10, name: "VNPT Hà Nội" },
        projectSnapshot: { id: 20, name: "Dự án Chuyển đổi số", code: "PRJ-CDS" },
        assigneeEmail: "engineer@ctin.vn",
      };

      const renderer = create(
        React.createElement(TicketQueue, {
          isLoading: false,
          items: [mobileTicket],
          onOpenTicket,
          onActionTicket,
        }),
      );

      const card = renderer.root.findByProps({
        "aria-label": `Phiếu ${mobileTicket.ticketNumber}: ${mobileTicket.summary}`,
      });
      expect(card).toBeDefined();

      const summary = renderer.root.findByProps({ "data-ticket-summary": "TSS-0001" });
      expect(summary.children).toContain("Mất kết nối");

      const spans = renderer.root.findAllByType("span").flatMap((s) => s.children);
      expect(spans).toContain("VNPT Hà Nội");
      expect(spans).toContain("Dự án Chuyển đổi số");
      expect(spans).toContain("engineer@ctin.vn");

      card.props.onClick();
      expect(onOpenTicket).toHaveBeenCalledWith(mobileTicket);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
