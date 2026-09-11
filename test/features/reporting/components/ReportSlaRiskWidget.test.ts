import { DefaultButton, DetailsList, initializeIcons } from "@fluentui/react";
import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  const MockApexChart = (props: Record<string, unknown>) => ReactRuntime.createElement("div", {
    ...props,
    "data-apex-chart": true,
  });
  return { __esModule: true, default: MockApexChart };
});

jest.mock("@fluentui/react", () => {
  const actual = jest.requireActual("@fluentui/react");
  const ReactRuntime = require("react");
  return {
    ...actual,
    DetailsList: ({ columns, items }: { columns: Array<{ key: string; name: string; onRender?: (item: unknown) => unknown }>; items: unknown[] }) =>
      ReactRuntime.createElement("div", {
        "data-column-names": columns.map((column) => column.name).join("|"),
        "data-fluent-details-list": true,
      }, columns.map((column) => column.onRender
        ? ReactRuntime.createElement("span", { key: column.key }, column.onRender(items[0]))
        : null)),
  };
});

import ReportSlaRiskWidget from "../../../../src/features/reporting/components/phase2/ReportSlaRiskWidget";
import { getReportPhase2LayoutMode } from "../../../../src/features/reporting/components/phase2/ReportPhase2Panel";
import { ticket } from "../helpers/reportPhase2Fixtures";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

initializeIcons(undefined, { disableWarnings: true });

const nodeMock = (focus: jest.Mock) => (element: { props: Record<string, unknown> }) => {
  if (element.props["data-focus-target"]) return { focus };
  return {
    addEventListener: jest.fn(),
    clientWidth: 0,
    removeEventListener: jest.fn(),
    scrollLeft: 0,
    scrollTop: 0,
    scrollWidth: 0,
    style: {},
  };
};

if (typeof globalThis.window === "undefined") {
  Object.assign(globalThis, { window: { clearTimeout, setTimeout } });
}
Object.assign(globalThis.window as unknown as Record<string, unknown>, {
  FabricConfig: { disableFocusRects: true },
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});

describe("ReportSlaRiskWidget", () => {
  it("shows a safe local error and retries only the SLA Risk request", async () => {
    const onRetry = jest.fn();
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "error", message: "https://tenant.sharepoint.com/LST_SLA: InternalField" },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry,
    }));
    await act(async () => undefined);
    const retry = renderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Thử lại nguy cơ vi phạm SLA")!;

    await act(async () => { retry.props.onClick(); });

    expect(JSON.stringify(renderer.toJSON())).toContain("Không thể tải dữ liệu nguy cơ vi phạm SLA.");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("sharepoint.com");
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "breached" })).toHaveLength(0);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("keeps hook order when SLA Risk resolves after loading", async () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "loading" },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));

    await act(async () => {
      renderer.update(React.createElement(ReportSlaRiskWidget, {
        state: { kind: "ready", rows: [{ ...ticket(), slaStatus: "At Risk" as const }], dataQuality: completeDataQuality() },
        layoutMode: "desktop",
        onOpenTicket: jest.fn(),
        onRetry: jest.fn(),
      }));
    });
    expect(renderer.root.findByType(ReportSlaRiskWidget).props.state.kind).toBe("ready");
  });

  it("groups SLA Risk rows by ticket type without showing an unknown root-cause bucket", () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: {
        kind: "ready",
        rows: [
          { ...ticket({ ticketId: 1, ticketType: "Incident" }), slaStatus: "At Risk" as const },
          { ...ticket({ ticketId: 2, ticketType: "Incident" }), slaStatus: "Breached" as const },
          { ...ticket({ ticketId: 3, ticketType: "Software" }), slaStatus: "At Risk" as const },
          { ...ticket({ ticketId: 4, ticketType: undefined }), slaStatus: "At Risk" as const },
        ],
        dataQuality: completeDataQuality(),
      },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));
    const chart = renderer.root.findByProps({ "data-apex-chart": true });
    const chartRegion = renderer.root.findByProps({
      "aria-label": "Phân bổ phiếu nguy cơ SLA theo loại phiếu: Sự cố: 2 phiếu; Phần mềm: 1 phiếu; Chưa phân loại: 1 phiếu",
      role: "img",
    });
    const snapshot = JSON.stringify(renderer.toJSON());

    expect(chart.props.options.labels).toEqual(["Sự cố", "Phần mềm", "Chưa phân loại"]);
    expect(chart.props.series).toEqual([2, 1, 1]);
    expect(chartRegion.props["aria-label"]).toContain("Sự cố: 2 phiếu");
    expect(snapshot).toContain("Loại phiếu");
    expect(snapshot).not.toContain("Nguyên nhân");
    expect(snapshot).toContain("Phân bổ phiếu nguy cơ SLA theo loại phiếu");
    expect(snapshot).not.toContain("Chưa rõ");
  });

  it.each([
    [768, "mobile", false],
    [769, "tablet", true],
    [1024, "tablet", true],
    [1025, "desktop", true],
  ] as const)("uses the approved SLA Risk representation at %ipx", (width, layoutMode, expectsTable) => {
    const onOpenTicket = jest.fn();
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "ready", rows: [{ ...ticket({ ticketId: 77, severityCode: "Critical" }), slaStatus: "Breached", remainingMinutes: -10, resolutionDueAt: "2026-08-01T10:00:00.000Z" }], dataQuality: completeDataQuality() },
      layoutMode: getReportPhase2LayoutMode(width),
      onOpenTicket,
      onRetry: jest.fn(),
    }));

    const action = renderer.root.findAllByProps({ "data-ticket-action": 77 })[0];
    action.props.onClick();

    expect(getReportPhase2LayoutMode(width)).toBe(layoutMode);
    expect(renderer.root.findAllByProps({ "data-report-region": "sla-risk-table" }).length > 0).toBe(expectsTable);
    expect(renderer.root.findAllByProps({ "data-report-row": "sla-risk-card" }).length > 0).toBe(!expectsTable);
    expect(renderer.root.findAllByProps({ "data-apex-chart": true })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ "data-severity": "critical" })).toHaveLength(1);
    expect(JSON.stringify(renderer.toJSON())).toContain("Nghiêm trọng");
    expect(JSON.stringify(renderer.toJSON())).toContain("Đã quá hạn");
    expect(JSON.stringify(renderer.toJSON())).not.toContain(">Critical<");
    expect(JSON.stringify(renderer.toJSON())).toContain("01/08/2026");
    expect(JSON.stringify(renderer.toJSON())).toContain("17:00");
    expect(onOpenTicket).toHaveBeenCalledWith(77);
  });

  it("renders a safe remaining-time value in the desktop table", () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "ready", rows: [{ ...ticket(), slaStatus: "At Risk", remainingMinutes: undefined }], dataQuality: completeDataQuality() },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));
    const snapshot = JSON.stringify(renderer.toJSON());

    expect(snapshot).toContain("Thời gian còn lại");
    expect(snapshot).toContain("—");
    expect(snapshot).not.toContain("N/A");
  });

  it("summarizes the current SLA Risk rows and presents assignee information", () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: {
        kind: "ready",
        rows: [
          { ...ticket({ ticketId: 1, severityCode: "Critical", assigneeEmail: undefined }), slaStatus: "Breached" as const },
          { ...ticket({ ticketId: 2, severityCode: "Critical", assigneeEmail: "   " }), slaStatus: "At Risk" as const },
          { ...ticket({ ticketId: 3, severityCode: "High", assigneeEmail: "owner@ctin.vn" }), slaStatus: "At Risk" as const },
        ],
        dataQuality: completeDataQuality(),
      },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));
    const snapshot = JSON.stringify(renderer.toJSON());

    const breachedCard = renderer.root.findAllByProps({ "data-sla-risk-summary": "breached" })[0];

    expect(breachedCard.props["data-summary-count"]).toBe(1);
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "at-risk" })[0].props["data-summary-count"]).toBe(2);
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "critical" })[0].props["data-summary-count"]).toBe(2);
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "unassigned" })[0].props["data-summary-count"]).toBe(2);
    expect(snapshot).toContain("Người xử lý");
    expect(snapshot).not.toContain("Gợi ý");
    expect(snapshot).toContain("Chưa phân công");
    expect(breachedCard.type).toBe("div");
    expect(breachedCard.props.onClick).toBeUndefined();
    expect(breachedCard.props.tabIndex).toBeUndefined();
  });

  it("shows assignee field in a mobile card", () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "ready", rows: [{ ...ticket({ assigneeEmail: " ", ticketType: "Incident" }), slaStatus: "At Risk" as const }], dataQuality: completeDataQuality() },
      layoutMode: "mobile",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));
    const snapshot = JSON.stringify(renderer.toJSON());

    expect(snapshot).toContain("Người xử lý");
    expect(snapshot).toContain("Loại phiếu");
    expect(snapshot).toContain("Sự cố");
    expect(snapshot).not.toContain("Gợi ý");
    expect(snapshot).toContain("Chưa phân công");
  });

  it("does not steal focus on autonomous ready and focuses after retry reaches ready", async () => {
    const focus = jest.fn();
    const onRetry = jest.fn();
    const ready = { kind: "ready", rows: [{ ...ticket(), slaStatus: "At Risk" as const }], dataQuality: completeDataQuality() } as const;
    const common = { layoutMode: "mobile" as const, onOpenTicket: jest.fn(), onRetry };
    const renderer = create(React.createElement(ReportSlaRiskWidget, { ...common, state: ready }), {
      createNodeMock: nodeMock(focus),
    });

    expect(focus).not.toHaveBeenCalled();
    await act(async () => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" } })); });
    await act(async () => { renderer.root.findByType(DefaultButton).props.onClick(); });
    await act(async () => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "loading" } })); });
    expect(focus).not.toHaveBeenCalled();
    await act(async () => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: ready })); });

    expect(renderer.root.findByProps({ "data-focus-target": "sla-risk-mobile" }).props.tabIndex).toBe(-1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("focuses and completes retry intent when SLA Risk resolves empty", async () => {
    const focus = jest.fn();
    const onRetry = jest.fn();
    const common = { layoutMode: "desktop" as const, onOpenTicket: jest.fn(), onRetry };
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      ...common,
      state: { kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" },
    }), {
      createNodeMock: nodeMock(focus),
    });
    await act(async () => undefined);

    await act(async () => { renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Thử lại nguy cơ vi phạm SLA")!.props.onClick(); });
    await act(async () => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "loading" } })); });
    expect(focus).not.toHaveBeenCalled();
    await act(async () => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "empty" } })); });

    expect(renderer.root.findByProps({ "data-focus-target": "sla-risk-empty" }).props.tabIndex).toBe(-1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
    await act(async () => { renderer.update(React.createElement(ReportSlaRiskWidget, {
      ...common,
      state: { kind: "ready", rows: [{ ...ticket(), slaStatus: "At Risk" }], dataQuality: completeDataQuality() },
    })); });
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
