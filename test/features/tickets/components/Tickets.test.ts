import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core", () => ({
  ListEmptyState: () => null,
}));

import { Tickets } from "@features/tickets/components/Tickets/Tickets";
import type { ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";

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
    slaState: "AtRisk",
    slaElapsedPercent: 80,
  },
];

describe("Tickets", () => {
  it("provides a searchable workspace and delegates queue navigation", async () => {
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

    await act(async () => {
      renderer.root.findByProps({ placeholder: "Tìm theo mã, tiêu đề hoặc người xử lý" }).props.onChange("TSS-0012");
    });

    expect(renderer.root.findByProps({ "data-ticket-summary": "TSS-0012" }).children).toContain("Không truy cập được hệ thống");
    renderer.root.findAllByType("button").find((button) => button.children.includes("Tất cả phiếu"))?.props.onClick();
    expect(onQueueChange).toHaveBeenCalledWith("all");
  });
});
