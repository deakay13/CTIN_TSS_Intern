import * as React from "react";
import { act, create } from "react-test-renderer";
import type { IReportCustomerProjectMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import ReportCustomerProjectReport from "../../../../src/features/reporting/components/phase2/ReportCustomerProjectReport";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

let renderedColumns: Array<{ name: string; key: string; onRender?: (item: unknown) => unknown }> = [];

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

jest.mock("@core/ui/table/DataTable", () => {
  const ReactRuntime = require("react");
  return {
    __esModule: true,
    default: ({ columns, items }: { columns: Array<{ id: string; title: string; render?: (item: unknown) => unknown }>; items: unknown[] }) => {
      renderedColumns = columns.map((col) => ({ name: String(col.title), key: col.id, onRender: col.render }));
      return ReactRuntime.createElement("div", { "data-table": true, "aria-label": "Chỉ số khách hàng và dự án" }, columns.map((column) =>
        column.render ? ReactRuntime.createElement("span", { key: column.id }, column.render(items[0])) : null));
    },
  };
});

const row: IReportCustomerProjectMetrics = { grain: "CustomerProject", customerCode: "CUS-A", projectCode: "PRJ-A", ticketVolume: 1, slaMetCount: 0, slaBreachedCount: 0, slaNotConfiguredCount: 1, topTicketTypes: [{ key: "Incident", count: 1 }], topRootCauses: [{ key: "Network", count: 1 }] };
const customerOnly: IReportCustomerProjectMetrics = { ...row, grain: "Customer", projectCode: undefined };
const outOfScopeCustomer: IReportCustomerProjectMetrics = { ...customerOnly, isOutOfScope: true };
const projectOnly: IReportCustomerProjectMetrics = { ...row, grain: "Project", customerCode: undefined };

it("shows a named action before Customer/Project data is requested", () => {
  const onLoad = jest.fn();
  const renderer = create(React.createElement(ReportCustomerProjectReport, { layoutMode: "desktop", onLoad, onRetry: jest.fn(), state: { kind: "idle" } }));

  expect(JSON.stringify(renderer.toJSON())).toContain("Chưa tải dữ liệu.");
  act(() => { renderer.root.findByType("button").props.onClick(); });
  expect(onLoad).toHaveBeenCalledTimes(1);
});

it("uses Vietnamese customer/project cards on mobile and shows unavailable values as an em dash", () => {
  const renderer = create(React.createElement(ReportCustomerProjectReport, { layoutMode: "mobile", onDrilldown: jest.fn(), onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row, customerOnly, outOfScopeCustomer, projectOnly], dataQuality: completeDataQuality() } }));
  expect(renderer.root.findAllByProps({ "data-report-row": "customer-project-card" })).toHaveLength(4);
  expect(JSON.stringify(renderer.toJSON())).toContain("Chưa cấu hình");
  expect(JSON.stringify(renderer.toJSON())).toContain("Thời gian phản hồi trung bình");
  expect(JSON.stringify(renderer.toJSON())).toContain("Thời gian giải quyết trung bình");
  expect(JSON.stringify(renderer.toJSON())).toContain("—");
  expect(JSON.stringify(renderer.toJSON())).not.toContain("N/A");
  expect(JSON.stringify(renderer.toJSON())).toContain("Loại phiếu: ");
  expect(JSON.stringify(renderer.toJSON())).toContain("Incident");
  expect(JSON.stringify(renderer.toJSON())).toContain("Nguyên nhân gốc: ");
  expect(JSON.stringify(renderer.toJSON())).toContain("Network");
  expect(JSON.stringify(renderer.toJSON())).toContain("Khách hàng: CUS-A");
  expect(JSON.stringify(renderer.toJSON())).toContain("Dự án: PRJ-A");
  expect(JSON.stringify(renderer.toJSON())).toContain("Ngoài phạm vi / Khách hàng: CUS-A");
});

it.each(["tablet", "desktop"] as const)("renders every Customer/Project metric in %s table mode", (layoutMode) => {
  const onDrilldown = jest.fn();
  create(React.createElement(ReportCustomerProjectReport, { layoutMode, onDrilldown, onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row, customerOnly, outOfScopeCustomer, projectOnly], dataQuality: completeDataQuality() } }));
  expect(renderedColumns.map((column) => column.name)).toEqual(expect.arrayContaining(["Khách hàng", "Dự án", "Số lượng", "Đạt SLA", "Vi phạm SLA", "Chưa cấu hình", "Phản hồi trung bình (phút)", "Giải quyết trung bình (phút)", "Loại phiếu", "Nguyên nhân gốc", "Chi tiết"]));
  const projectCell = create(renderedColumns.find((column) => column.key === "project")!.onRender!(outOfScopeCustomer) as React.ReactElement);
  expect(JSON.stringify(projectCell.toJSON())).toContain("Bổ sung sau");
  const drilldown = renderedColumns.find((column) => column.key === "drilldown");
  const action = create(drilldown!.onRender!(outOfScopeCustomer) as React.ReactElement);
  act(() => { action.root.findByType("button").props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
  expect(onDrilldown).toHaveBeenCalledWith(outOfScopeCustomer);
});

it("wires the accessible mobile actions and retry callback", async () => {
  const onExport = jest.fn();
  const onDrilldown = jest.fn();
  const onRetry = jest.fn();
  const ready = create(React.createElement(ReportCustomerProjectReport, { layoutMode: "mobile", onDrilldown, onExport, onRetry, state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  const drilldownButton = ready.root.findAllByType("button").find((b) => b.props["aria-label"]?.includes("Xem phiếu"));
  await act(async () => {
    await drilldownButton?.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
  });
  expect(onDrilldown).toHaveBeenCalledWith(row);

  const failed = create(React.createElement(ReportCustomerProjectReport, { layoutMode: "mobile", onDrilldown, onExport, onRetry, state: { kind: "error", message: "safe" } }));
  act(() => { failed.root.findByType("button").props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
  expect(onRetry).toHaveBeenCalledTimes(1);
});
