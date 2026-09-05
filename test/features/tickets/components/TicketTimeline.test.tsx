/** @jest-environment jsdom */
import * as React from "react";
import { create } from "react-test-renderer";

import { TicketTimeline } from "@features/tickets/components/TicketTimeline/TicketTimeline";

describe("TicketTimeline Communication activity", () => {
  it("renders a distinct email evidence label", () => {
    const renderer = create(React.createElement(TicketTimeline, {
      events: [{
        id: 41,
        ticketId: 7,
        type: "CustomerUpdated",
        activityType: "Communication",
        actor: { email: "agent@ctin.vn", displayName: "Kỹ sư hỗ trợ" },
        occurredAt: new Date("2026-09-02T08:00:00.000Z"),
        changes: { content: "Đã gửi email khách hàng", messageKey: "MSG-1" },
      }],
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Trao đổi email");
    expect(output).toContain("Đã gửi email khách hàng");
    expect(output).not.toContain("Đã đổi trạng thái");
    renderer.unmount();
  });
});
