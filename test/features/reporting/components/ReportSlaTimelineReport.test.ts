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
import type { IReportSlaTimelineMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  return { __esModule: true, default: (props: unknown) => ReactRuntime.createElement("apex-chart", props) };
});

const row: IReportSlaTimelineMetrics = { day: "2026-07-30", bucketStartUtc: "2026-07-29T17:00:00.000Z", bucketEndUtc: "2026-07-30T17:00:00.000Z", severityKey: "Critical", slaDefinitionKey: "SLA-01:v1", eligibleTicketSlaCount: 1, warning: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1, availability: "available" }, breach: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1, availability: "available" }, pause: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, resume: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" } };

it("uses SLA timeline cards on mobile with distinct counts and rate", () => {
  const renderer = create(React.createElement(ReportSlaTimelineReport, { layoutMode: "mobile", onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  expect(renderer.root.findAllByProps({ "data-report-row": "sla-timeline-card" })).toHaveLength(1);
  expect(JSON.stringify(renderer.toJSON())).toContain("100.0%");
  expect(JSON.stringify(renderer.toJSON())).toContain("Nghiêm trọng");
  const rendered = JSON.stringify(renderer.toJSON());
  ["SLA đủ điều kiện: ", "Cảnh báo: ", "Vi phạm: ", "Tạm dừng: ", "Tiếp tục: ", "Chuyển cấp: "]
    .forEach((label) => expect(rendered).toContain(label));
});

it.each(["tablet", "desktop"] as const)("renders every SLA timeline metric in %s table mode", (layoutMode) => {
  const renderer = create(React.createElement(ReportSlaTimelineReport, { layoutMode, onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  const details = renderer.root.findByType(DetailsList);
  expect(details.props.ariaLabelForGrid).toBe("Chỉ số diễn biến SLA");
  expect(details.props.columns.map((column: { name: string }) => column.name)).toEqual(expect.arrayContaining(["Ngày", "Mức độ", "Mã SLA", "SLA đủ điều kiện", "Cảnh báo", "Vi phạm", "Tạm dừng", "Tiếp tục", "Chuyển cấp"]));
});

it("wires export and retry actions", () => {
  const onExport = jest.fn();
  const onRetry = jest.fn();
  const ready = create(React.createElement(ReportSlaTimelineReport, { layoutMode: "mobile", onExport, onRetry, state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  act(() => { ready.root.findByType("button").props.onClick(); });
  expect(onExport).toHaveBeenCalledTimes(1);

  const failed = create(React.createElement(ReportSlaTimelineReport, { layoutMode: "mobile", onExport, onRetry, state: { kind: "error", message: "safe" } }));
  act(() => { failed.root.findByType("button").props.onClick(); });
  expect(onRetry).toHaveBeenCalledTimes(1);
});
