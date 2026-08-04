import * as React from "react";
import { create } from "react-test-renderer";

jest.mock("@core", () => ({
  ListEmptyState: () => null,
}));

import { TicketQueue } from "@features/tickets/components/TicketQueue/TicketQueue";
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

  it("uses shared semantic states for loading, error, and empty queues", () => {
    const loading = create(React.createElement(TicketQueue, { isLoading: true, items: [], onOpenTicket: jest.fn() }));
    const error = create(React.createElement(TicketQueue, { isLoading: false, error: "Không thể tải", items: [], onOpenTicket: jest.fn() }));
    const empty = create(React.createElement(TicketQueue, { isLoading: false, items: [], onOpenTicket: jest.fn() }));

    expect(loading.root.findByProps({ role: "status" }).findByType("p").children).toContain("Đang tải danh sách phiếu yêu cầu...");
    expect(error.root.findByProps({ role: "alert" }).findByType("p").children).toContain("Không thể tải");
    expect(empty.root.findByProps({ role: "status" }).findByType("p").children).toContain("Hiện chưa có phiếu yêu cầu nào trong danh sách.");
  });
});
