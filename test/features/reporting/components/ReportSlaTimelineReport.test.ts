import * as React from "react";
import { act, create } from "react-test-renderer";
import ReportSlaTimelineReport from "../../../../src/features/reporting/components/phase2/ReportSlaTimelineReport";
import type { IReportSlaTimelineMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

let renderedTimelineColumns: Array<{ name: string }> = [];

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
  };
});

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  return { __esModule: true, default: (props: unknown) => ReactRuntime.createElement("apex-chart", props) };
});

jest.mock("@core/ui/table/DataTable", () => {
  const ReactRuntime = require("react");
  return {
    __esModule: true,
    default: ({ columns }: { columns: Array<{ id: string; title: string | React.ReactNode }> }) => {
      renderedTimelineColumns = columns.map((col) => ({ name: typeof col.title === "string" ? col.title : "SLA đủ điều kiện" }));
      return ReactRuntime.createElement("div", { "data-table": true, "aria-label": "Chỉ số diễn biến SLA" });
    },
  };
});

const row: IReportSlaTimelineMetrics = { day: "2026-07-30", bucketStartUtc: "2026-07-29T17:00:00.000Z", bucketEndUtc: "2026-07-30T17:00:00.000Z", severityKey: "Critical", slaDefinitionKey: "SLA-01:v1", eligibleTicketSlaCount: 1, warning: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1, availability: "available" }, breach: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1, availability: "available" }, pause: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, resume: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" } };
const dateRange = { fromInclusive: "2026-07-28T17:00:00.000Z", toExclusive: "2026-07-30T17:00:00.000Z", timeZone: "Asia/Ho_Chi_Minh" as const };

it("shows a named action before SLA Timeline data is requested", () => {
  const onLoad = jest.fn();
  const renderer = create(React.createElement(ReportSlaTimelineReport, { dateRange, layoutMode: "desktop", onLoad, onRetry: jest.fn(), state: { kind: "idle" } }));

  expect(JSON.stringify(renderer.toJSON())).toContain("Chưa tải dữ liệu.");
  act(() => { renderer.root.findByType("button").props.onClick(); });
  expect(onLoad).toHaveBeenCalledTimes(1);
});

it("uses SLA timeline cards on mobile with distinct counts and rate", () => {
  const renderer = create(React.createElement(ReportSlaTimelineReport, { dateRange, layoutMode: "mobile", onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  expect(renderer.root.findAllByProps({ "data-report-row": "sla-timeline-card" })).toHaveLength(1);
  expect(JSON.stringify(renderer.toJSON())).toContain("100.0%");
  expect(JSON.stringify(renderer.toJSON())).toContain("Critical");
  const rendered = JSON.stringify(renderer.toJSON());
  ["SLA đủ điều kiện: ", "Cảnh báo: ", "Vi phạm: ", "Tạm dừng: ", "Tiếp tục: ", "Chuyển cấp: "]
    .forEach((label) => expect(rendered).toContain(label));
});

it("preserves the original Warranty severity in the SLA timeline", () => {
  const renderer = create(React.createElement(ReportSlaTimelineReport, { dateRange, layoutMode: "mobile", onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [{ ...row, severityKey: "Warranty" }], dataQuality: completeDataQuality() } }));
  const rendered = JSON.stringify(renderer.toJSON());

  expect(rendered).toContain("Warranty");
  expect(rendered).not.toContain("Bảo hành");
});

it.each(["tablet", "desktop"] as const)("renders every SLA timeline metric in %s table mode", (layoutMode) => {
  create(React.createElement(ReportSlaTimelineReport, { dateRange, layoutMode, onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  expect(renderedTimelineColumns.map((column) => column.name)).toEqual(expect.arrayContaining(["Ngày", "Mức độ sự cố", "Mã SLA", "SLA đủ điều kiện", "Cảnh báo", "Vi phạm", "Tạm dừng", "Tiếp tục", "Chuyển cấp"]));
});

it("wires export and retry actions", () => {
  const onExport = jest.fn();
  const onRetry = jest.fn();
  const ready = create(React.createElement(ReportSlaTimelineReport, { dateRange, layoutMode: "mobile", onExport, onRetry, state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  const exportButton = ready.root.findAllByType("button").find((b) => b.children.includes("Xuất báo cáo") || b.props.text === "Xuất báo cáo");
  act(() => { exportButton?.props.onClick(); });
  expect(onExport).toHaveBeenCalledTimes(1);

  const failed = create(React.createElement(ReportSlaTimelineReport, { dateRange, layoutMode: "mobile", onExport, onRetry, state: { kind: "error", message: "safe" } }));
  const retryButton = failed.root.findAllByType("button").find((b) => b.children.includes("Thử lại") || b.props.text === "Thử lại");
  act(() => { retryButton?.props.onClick(); });
  expect(onRetry).toHaveBeenCalledTimes(1);
});
