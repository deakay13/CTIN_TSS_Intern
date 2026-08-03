jest.mock("@fluentui/react", () => {
  const actual = jest.requireActual("@fluentui/react");
  const ReactRuntime = require("react");
  const Button = ({ text, ...props }: { text: string }) => ReactRuntime.createElement("button", props, text);
  return {
    ...actual,
    DefaultButton: Button,
    PrimaryButton: Button,
    ProgressIndicator: (props: unknown) => ReactRuntime.createElement("progress-indicator", props),
    MessageBar: ({ children, actions, ...props }: { children: unknown; actions: unknown }) => ReactRuntime.createElement("message-bar", props, children, actions),
    DetailsList: (props: unknown) => ReactRuntime.createElement("details-list", props),
  };
});

import * as React from "react";
import { DetailsList } from "@fluentui/react";
import { act, create } from "react-test-renderer";
import ReportSlaTimelineReport from "../../../../src/features/reporting/components/phase2/ReportSlaTimelineReport";

const row = { severityKey: "Critical", slaDefinitionKey: "SLA-01:v1", ticketCount: 1, warningCount: 1, breachCount: 1, pauseCount: 0, resumeCount: 0, escalationCount: 0 };

it("uses SLA timeline cards on mobile without a ratio", () => {
  const renderer = create(React.createElement(ReportSlaTimelineReport, { layoutMode: "mobile", onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row] } }));
  expect(renderer.root.findAllByProps({ "data-report-row": "sla-timeline-card" })).toHaveLength(1);
  expect(JSON.stringify(renderer.toJSON())).not.toContain("ratio");
  expect(JSON.stringify(renderer.toJSON())).toContain("Nghiêm trọng");
  const rendered = JSON.stringify(renderer.toJSON());
  ["Phiếu: ", "Cảnh báo: ", "Vi phạm: ", "Tạm dừng: ", "Tiếp tục: ", "Chuyển cấp: "]
    .forEach((label) => expect(rendered).toContain(label));
});

it.each(["tablet", "desktop"] as const)("renders every SLA timeline count in %s table mode", (layoutMode) => {
  const renderer = create(React.createElement(ReportSlaTimelineReport, { layoutMode, onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row] } }));
  const details = renderer.root.findByType(DetailsList);
  expect(details.props.ariaLabelForGrid).toBe("Chỉ số diễn biến SLA");
  expect(details.props.columns.map((column: { name: string }) => column.name)).toEqual(expect.arrayContaining(["Mức độ", "Bản chụp SLA", "Phiếu", "Cảnh báo", "Vi phạm", "Tạm dừng", "Tiếp tục", "Chuyển cấp"]));
});

it("wires export and retry actions", () => {
  const onExport = jest.fn();
  const onRetry = jest.fn();
  const ready = create(React.createElement(ReportSlaTimelineReport, { layoutMode: "mobile", onExport, onRetry, state: { kind: "ready", rows: [row] } }));
  act(() => { ready.root.findByType("button").props.onClick(); });
  expect(onExport).toHaveBeenCalledTimes(1);

  const failed = create(React.createElement(ReportSlaTimelineReport, { layoutMode: "mobile", onExport, onRetry, state: { kind: "error", message: "safe" } }));
  act(() => { failed.root.findByType("button").props.onClick(); });
  expect(onRetry).toHaveBeenCalledTimes(1);
});
