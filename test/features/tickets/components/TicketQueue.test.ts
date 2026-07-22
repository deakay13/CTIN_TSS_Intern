import * as React from "react";
import { create } from "react-test-renderer";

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
  it("renders the typed ticket summary and opens an accessible ticket", () => {
    const onOpenTicket = jest.fn();
    const renderer = create(
      React.createElement(TicketQueue, {
        isLoading: false,
        items: [ticket],
        onOpenTicket,
      }),
    );

    expect(renderer.root.findByProps({ "data-ticket-summary": "TSS-0001" }).children).toContain("Mất kết nối");
    renderer.root.findByProps({ "aria-label": "Mở yêu cầu TSS-0001" }).props.onClick();
    expect(onOpenTicket).toHaveBeenCalledWith(ticket);
  });
});
