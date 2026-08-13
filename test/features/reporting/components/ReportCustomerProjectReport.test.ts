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
import type { IReportCustomerProjectMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import ReportCustomerProjectReport from "../../../../src/features/reporting/components/phase2/ReportCustomerProjectReport";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

const row: IReportCustomerProjectMetrics = { grain: "CustomerProject", customerCode: "CUS-A", projectCode: "PRJ-A", ticketVolume: 1, slaMetCount: 0, slaBreachedCount: 0, slaNotConfiguredCount: 1, topTicketTypes: [{ key: "Incident", count: 1 }], topRootCauses: [{ key: "Network", count: 1 }] };
const customerOnly: IReportCustomerProjectMetrics = { ...row, grain: "Customer", projectCode: undefined };
const projectOnly: IReportCustomerProjectMetrics = { ...row, grain: "Project", customerCode: undefined };

it("uses Vietnamese customer/project cards on mobile and shows unavailable values as an em dash", () => {
  const renderer = create(React.createElement(ReportCustomerProjectReport, { layoutMode: "mobile", onDrilldown: jest.fn(), onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row, customerOnly, projectOnly], dataQuality: completeDataQuality() } }));
  expect(renderer.root.findAllByProps({ "data-report-row": "customer-project-card" })).toHaveLength(3);
  expect(JSON.stringify(renderer.toJSON())).toContain("Chưa cấu hình");
  expect(JSON.stringify(renderer.toJSON())).toContain("Thời gian phản hồi trung bình");
  expect(JSON.stringify(renderer.toJSON())).toContain("Thời gian giải quyết trung bình");
  expect(JSON.stringify(renderer.toJSON())).toContain("—");
  expect(JSON.stringify(renderer.toJSON())).not.toContain("N/A");
  expect(JSON.stringify(renderer.toJSON())).toContain("Loại phiếu: ");
  expect(JSON.stringify(renderer.toJSON())).toContain("Incident: 1");
  expect(JSON.stringify(renderer.toJSON())).toContain("Nguyên nhân gốc: ");
  expect(JSON.stringify(renderer.toJSON())).toContain("Network: 1");
  expect(JSON.stringify(renderer.toJSON())).toContain("Khách hàng: CUS-A");
  expect(JSON.stringify(renderer.toJSON())).toContain("Dự án: PRJ-A");
});

it.each(["tablet", "desktop"] as const)("renders every Customer/Project metric in %s table mode", (layoutMode) => {
  const onDrilldown = jest.fn();
  const renderer = create(React.createElement(ReportCustomerProjectReport, { layoutMode, onDrilldown, onExport: jest.fn(), onRetry: jest.fn(), state: { kind: "ready", rows: [row, customerOnly, projectOnly], dataQuality: completeDataQuality() } }));
  const details = renderer.root.findByType(DetailsList);
  expect(details.props.ariaLabelForGrid).toBe("Chỉ số khách hàng và dự án");
  expect(details.props.columns.map((column: { name: string }) => column.name)).toEqual(expect.arrayContaining(["Khách hàng", "Dự án", "Số lượng", "Đạt SLA", "Vi phạm SLA", "Chưa cấu hình", "Phản hồi trung bình (phút)", "Giải quyết trung bình (phút)", "Loại phiếu", "Nguyên nhân gốc", "Chi tiết"]));
  const drilldown = details.props.columns.find((column: { key: string }) => column.key === "drilldown");
  const action = create(drilldown.onRender(customerOnly));
  act(() => { action.root.findByType("button").props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
  expect(onDrilldown).toHaveBeenCalledWith(customerOnly);
});

it("wires the accessible mobile actions and retry callback", () => {
  const onExport = jest.fn();
  const onDrilldown = jest.fn();
  const onRetry = jest.fn();
  const ready = create(React.createElement(ReportCustomerProjectReport, { layoutMode: "mobile", onDrilldown, onExport, onRetry, state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() } }));
  const buttons = ready.root.findAllByType("button");
  act(() => {
    buttons[0].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    buttons[1].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
  });
  expect(onExport).toHaveBeenCalledTimes(1);
  expect(onDrilldown).toHaveBeenCalledWith(row);

  const failed = create(React.createElement(ReportCustomerProjectReport, { layoutMode: "mobile", onDrilldown, onExport, onRetry, state: { kind: "error", message: "safe" } }));
  act(() => { failed.root.findByType("button").props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
  expect(onRetry).toHaveBeenCalledTimes(1);
});
