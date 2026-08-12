import * as React from "react";
import { create } from "react-test-renderer";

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

import { TicketQueue } from "@features/tickets/components/TicketQueue/TicketQueue";
import { getTicketStatusPresentation } from "@features/tickets/components/ticketStatusPresentation";
import type { ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";
import * as fs from "fs";
import * as path from "path";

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
  it("keeps pagination responsive at mobile, tablet, and desktop breakpoints", () => {
    const stylesheet = fs.readFileSync(path.resolve(__dirname, "../../../../src/features/tickets/components/TicketQueue/TicketQueuePagination.module.scss"), "utf8");
    expect(stylesheet).toMatch(/max-width:\s*768px/);
    expect(stylesheet).toMatch(/min-width:\s*769px/);
    expect(stylesheet).toMatch(/max-width:\s*1024px/);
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

  it("renders the typed ticket summary and opens a ticket from the data table row", () => {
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
    expect(onOpenTicket).toHaveBeenCalledWith(ticket);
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
    expect(getTicketStatusPresentation("Cancelled")).toEqual({ label: "Đã hủy", tone: "danger" });
  });

  it("shows an SLA configuration failure on the affected ticket instead of a healthy SLA state", () => {
    const renderer = create(
      React.createElement(TicketQueue, {
        isLoading: false,
        items: [{ ...ticket, slaConfigurationError: "SLA Definition #10 is not Published." }],
        onOpenTicket: jest.fn(),
      }),
    );

    expect(renderer.root.findAllByProps({ title: "SLA Definition #10 is not Published." })).toHaveLength(1);
    expect(renderer.root.findAllByType("span").some((node) => node.children.includes("Cần cấu hình SLA"))).toBe(true);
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
    const assignedKeys = assigned.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items.map((item: { key: string }) => item.key);
    const assignedStatusItem = assigned.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items.find((item: { key: string }) => item.key === "status");
    expect(assignedKeys).toContain("status");
    expect(assignedStatusItem.text).toBe("Bắt đầu xử lý");
    expect(assignedKeys).not.toContain("assign");
    expect(assignedKeys).not.toContain("close");

    const pendingApproval = create(React.createElement(TicketQueue, {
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
      isLoading: false,
      items: [{ ...ticket, status: "InProgress", workflowCapabilities: { canWait: true } }],
      onOpenTicket: jest.fn(),
      onActionTicket: jest.fn(),
    }));
    const waitStatusItem = inProgress.root.findByProps({ "data-component": "icon-button" }).props.menuProps.items.find((item: { key: string }) => item.key === "status");
    expect(waitStatusItem.text).toBe("Chuyển sang chờ");
  });
});
