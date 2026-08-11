import * as React from "react";
import { create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});

import { TicketTimeline } from "@features/tickets/components/TicketTimeline/TicketTimeline";

describe("TicketTimeline historical FRM response", () => {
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
});
