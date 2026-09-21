/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";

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

  it("limits to 5 events by default and expands when clicking Xem thêm", () => {
    const makeEvent = (index: number) => ({
      id: index,
      ticketId: 7,
      type: "StatusChanged",
      actor: { email: `user${index}@ctin.vn`, displayName: `User ${index}` },
      occurredAt: new Date(`2026-09-02T0${index}:00:00.000Z`),
      changes: { content: `Event content ${index}` },
    });

    const events = [
      makeEvent(1),
      makeEvent(2),
      makeEvent(3),
      makeEvent(4),
      makeEvent(5),
      makeEvent(6),
      makeEvent(7),
    ];

    let renderer: ReturnType<typeof create>;
    act(() => {
      renderer = create(React.createElement(TicketTimeline, { events }));
    });

    const initialJson = JSON.stringify(renderer!.toJSON());
    expect(initialJson).toContain("Event content 1");
    expect(initialJson).toContain("Event content 5");
    expect(initialJson).not.toContain("Event content 6");
    expect(initialJson).toContain("Xem thêm 2 hoạt động cũ hơn (5/7)");

    const button = renderer!.root.findByProps({ "aria-expanded": false });
    act(() => {
      button.props.onClick();
    });

    const expandedJson = JSON.stringify(renderer!.toJSON());
    expect(expandedJson).toContain("Event content 6");
    expect(expandedJson).toContain("Event content 7");
    expect(expandedJson).toContain("Thu gọn bớt hoạt động");

    renderer!.unmount();
  });
});

