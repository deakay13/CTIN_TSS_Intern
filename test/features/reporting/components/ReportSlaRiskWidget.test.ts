import { DefaultButton, DetailsList, initializeIcons } from "@fluentui/react";
import * as React from "react";
import { act, create } from "react-test-renderer";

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

initializeIcons(undefined, { disableWarnings: true });

if (typeof globalThis.window === "undefined") {
  Object.assign(globalThis, { window: { clearTimeout, setTimeout } });
}
Object.assign(globalThis.window as unknown as Record<string, unknown>, {
  FabricConfig: { disableFocusRects: true },
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  setTimeout: (callback: () => void) => { callback(); return 0; },
  clearTimeout: () => undefined,
});

describe("ReportSlaRiskWidget", () => {
  it("shows a safe local error and retries only the SLA Risk request", () => {
    const onRetry = jest.fn();
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "error", message: "https://tenant.sharepoint.com/LST_SLA: InternalField" },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry,
    }));
    const retry = renderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Thử lại nguy cơ vi phạm SLA")!;

    retry.props.onClick();

    expect(JSON.stringify(renderer.toJSON())).toContain("Không thể tải dữ liệu nguy cơ vi phạm SLA.");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("sharepoint.com");
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "breached" })).toHaveLength(0);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each([
    [768, "mobile", false],
    [769, "tablet", true],
    [1024, "tablet", true],
    [1025, "desktop", true],
  ] as const)("uses the approved SLA Risk representation at %ipx", (width, layoutMode, expectsTable) => {
    const onOpenTicket = jest.fn();
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "ready", rows: [{ ...ticket({ ticketId: 77, severityCode: "Critical" }), slaStatus: "Breached", remainingMinutes: -10, resolutionDueAt: "2026-08-01T10:00:00.000Z" }] },
      layoutMode: getReportPhase2LayoutMode(width),
      onOpenTicket,
      onRetry: jest.fn(),
    }));

    const action = renderer.root.findAllByProps({ "data-ticket-action": 77 })[0];
    action.props.onClick();

    expect(getReportPhase2LayoutMode(width)).toBe(layoutMode);
    expect(renderer.root.findAllByProps({ "data-fluent-details-list": true }).length > 0).toBe(expectsTable);
    expect(renderer.root.findAllByProps({ "data-report-row": "sla-risk-card" }).length > 0).toBe(!expectsTable);
    expect(renderer.root.findAllByProps({ "data-severity": "critical" })).toHaveLength(1);
    expect(JSON.stringify(renderer.toJSON())).toContain("Nghiêm trọng");
    expect(JSON.stringify(renderer.toJSON())).toContain("Vi phạm SLA");
    expect(JSON.stringify(renderer.toJSON())).not.toContain(">Critical<");
    expect(JSON.stringify(renderer.toJSON())).toContain("01/08/2026");
    expect(JSON.stringify(renderer.toJSON())).toContain("17:00");
    expect(onOpenTicket).toHaveBeenCalledWith(77);
  });

  it("renders a safe remaining-time value in the desktop table", () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "ready", rows: [{ ...ticket(), slaStatus: "At Risk", remainingMinutes: undefined }] },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));
    const table = renderer.root.findByProps({ "data-fluent-details-list": true });

    expect(table.props["data-column-names"]).toContain("Thời gian còn lại");
    expect(JSON.stringify(renderer.toJSON())).toContain("—");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("N/A");
  });

  it("summarizes the current SLA Risk rows and presents assignee guidance", () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: {
        kind: "ready",
        rows: [
          { ...ticket({ ticketId: 1, severityCode: "Critical", assigneeEmail: undefined }), slaStatus: "Breached" as const },
          { ...ticket({ ticketId: 2, severityCode: "Critical", assigneeEmail: "   " }), slaStatus: "At Risk" as const },
          { ...ticket({ ticketId: 3, severityCode: "High", assigneeEmail: "owner@ctin.vn" }), slaStatus: "At Risk" as const },
        ],
      },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));
    const table = renderer.root.findByProps({ "data-fluent-details-list": true });
    const snapshot = JSON.stringify(renderer.toJSON());

    const breachedCard = renderer.root.findAllByProps({ "data-sla-risk-summary": "breached" })[0];

    expect(breachedCard.props["data-summary-count"]).toBe(1);
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "at-risk" })[0].props["data-summary-count"]).toBe(2);
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "critical" })[0].props["data-summary-count"]).toBe(2);
    expect(renderer.root.findAllByProps({ "data-sla-risk-summary": "unassigned" })[0].props["data-summary-count"]).toBe(2);
    expect(table.props["data-column-names"]).toContain("Người xử lý");
    expect(table.props["data-column-names"]).toContain("Gợi ý");
    expect(snapshot).toContain("Chưa phân công");
    expect(snapshot).toContain("Cần phân công");
    expect(breachedCard.type).toBe("div");
    expect(breachedCard.props.onClick).toBeUndefined();
    expect(breachedCard.props.tabIndex).toBeUndefined();
  });

  it("shows assignee and guidance fields in a mobile card", () => {
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      state: { kind: "ready", rows: [{ ...ticket({ assigneeEmail: " " }), slaStatus: "At Risk" as const }] },
      layoutMode: "mobile",
      onOpenTicket: jest.fn(),
      onRetry: jest.fn(),
    }));
    const snapshot = JSON.stringify(renderer.toJSON());

    expect(snapshot).toContain("Người xử lý");
    expect(snapshot).toContain("Gợi ý");
    expect(snapshot).toContain("Chưa phân công");
    expect(snapshot).toContain("Cần phân công");
  });

  it("does not steal focus on autonomous ready and focuses after retry reaches ready", () => {
    const focus = jest.fn();
    const onRetry = jest.fn();
    const ready = { kind: "ready", rows: [{ ...ticket(), slaStatus: "At Risk" as const }] } as const;
    const common = { layoutMode: "mobile" as const, onOpenTicket: jest.fn(), onRetry };
    const renderer = create(React.createElement(ReportSlaRiskWidget, { ...common, state: ready }), {
      createNodeMock: (element) => element.props["data-focus-target"] === "sla-risk-mobile" ? { focus } : {},
    });

    expect(focus).not.toHaveBeenCalled();
    act(() => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" } })); });
    act(() => { renderer.root.findByType(DefaultButton).props.onClick(); });
    act(() => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "loading" } })); });
    expect(focus).not.toHaveBeenCalled();
    act(() => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: ready })); });

    expect(renderer.root.findByProps({ "data-focus-target": "sla-risk-mobile" }).props.tabIndex).toBe(-1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("focuses and completes retry intent when SLA Risk resolves empty", () => {
    const focus = jest.fn();
    const onRetry = jest.fn();
    const common = { layoutMode: "desktop" as const, onOpenTicket: jest.fn(), onRetry };
    const renderer = create(React.createElement(ReportSlaRiskWidget, {
      ...common,
      state: { kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" },
    }), {
      createNodeMock: (element) => element.props["data-focus-target"] === "sla-risk-empty" ? { focus } : {},
    });
    act(() => undefined);

    act(() => { renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Thử lại nguy cơ vi phạm SLA")!.props.onClick(); });
    act(() => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "loading" } })); });
    expect(focus).not.toHaveBeenCalled();
    act(() => { renderer.update(React.createElement(ReportSlaRiskWidget, { ...common, state: { kind: "empty" } })); });

    expect(renderer.root.findByProps({ "data-focus-target": "sla-risk-empty" }).props.tabIndex).toBe(-1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
    act(() => { renderer.update(React.createElement(ReportSlaRiskWidget, {
      ...common,
      state: { kind: "ready", rows: [{ ...ticket(), slaStatus: "At Risk" }] },
    })); });
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
