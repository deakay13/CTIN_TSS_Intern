import * as React from "react";
import { create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});

import { TicketTimeline } from "@features/tickets/components/TicketTimeline/TicketTimeline";

describe("TicketTimeline historical FRM response", () => {
  it("labels the initial SharePoint status activity as initialized", () => {
    const renderer = create(React.createElement(TicketTimeline, {
      events: [{
        ticketId: 71,
        type: "StatusChanged",
        actor: { email: "creator@ctin.vn", displayName: "Người tạo" },
        occurredAt: new Date("2026-08-11T07:00:00.000Z"),
        changes: { content: "Created by creator@ctin.vn" },
      }],
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Đã khởi tạo");
    expect(output).toContain("Đã tạo bởi creator@ctin.vn");
    expect(output).not.toContain("Đã đổi trạng thái");
  });

  it("renders Vietnamese activity labels and readable details", () => {
    const renderer = create(React.createElement(TicketTimeline, {
      events: [{
        ticketId: 71,
        type: "StatusChanged",
        actor: { email: "engineer@ctin.vn", displayName: "Kỹ sư hỗ trợ" },
        occurredAt: new Date("2026-08-11T08:00:00.000Z"),
        changes: { content: "Status by engineer@ctin.vn", durationMinutes: 30 },
      }],
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("LỊCH SỬ HOẠT ĐỘNG");
    expect(output).toContain("Đã đổi trạng thái");
    expect(output).toContain("Nội dung: Đã đổi trạng thái bởi engineer@ctin.vn");
    expect(output).toContain("Thời lượng (phút): 30");
    expect(output).not.toContain("StatusChanged");
  });

  it("renders fields and answers from the linked immutable snapshot", () => {
    const renderer = create(React.createElement(TicketTimeline, {
      events: [],
      formResponseId: 700,
      formResponse: {
        responseId: 700,
        ticketId: 71,
        templateCode: "CLOSE-DEFAULT",
        version: 1,
        templateCodeVersion: "CLOSE-DEFAULT_1",
        responseSummary: "Bằng chứng: Snapshot cũ",
        fields: [{ fieldCode: "Evidence", label: "Bằng chứng", type: "MultipleLines", required: true }],
        answers: { Evidence: "Snapshot cũ" },
      },
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("CLOSE-DEFAULT");
    expect(output).toContain("bản phát hành");
    expect(output).toContain("Bằng chứng");
    expect(output).toContain("Snapshot cũ");
  });

  it("only exposes Worklog correction when the capability is granted", () => {
    const event = {
      ticketId: 71,
      id: 17,
      type: "StatusChanged" as const,
      activityType: "Worklog",
      actor: { email: "engineer@ctin.vn", displayName: "Engineer" },
      occurredAt: new Date("2026-08-11T08:00:00.000Z"),
      changes: { content: "Collected logs", durationMinutes: 30 },
    };
    const denied = create(React.createElement(TicketTimeline, { events: [event], canCorrectWorklog: false, onCorrectWorklog: jest.fn() }));
    expect(JSON.stringify(denied.toJSON())).not.toContain("Correction");
    denied.unmount();
    const allowed = create(React.createElement(TicketTimeline, { events: [event], canCorrectWorklog: true, onCorrectWorklog: jest.fn() }));
    expect(JSON.stringify(allowed.toJSON())).toContain("Correction");
    allowed.unmount();
  });
});
