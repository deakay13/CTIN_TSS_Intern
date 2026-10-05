import { DefaultButton, Dropdown, PrimaryButton, initializeIcons } from "@fluentui/react";
import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@fluentui/react", () => {
  const actual = jest.requireActual("@fluentui/react");
  const ReactRuntime = require("react");
  return {
    ...actual,
  };
});

jest.mock("@core/ui/table/DataTable", () => {
  const ReactRuntime = require("react");
  const DataTable = ({ columns, items }: { columns: Array<{ id: string; render: (item: unknown) => unknown }>; items: unknown[] }) =>
    ReactRuntime.createElement("div", { "data-core-data-table": true }, columns.map((column) =>
      ReactRuntime.createElement("span", { key: column.id }, items[0] ? column.render(items[0]) : null)));
  return { __esModule: true, default: DataTable };
});

import ReportDrilldownList from "../../../../src/features/reporting/components/phase2/ReportDrilldownList";
import DataTable from "@core/ui/table/DataTable";
import { ticket } from "../helpers/reportPhase2Fixtures";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

initializeIcons(undefined, { disableWarnings: true });

if (typeof globalThis.window === "undefined") {
  Object.assign(globalThis, {
    window: {
      innerHeight: 768,
      innerWidth: 1025,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      clearTimeout,
      setTimeout,
    },
  });
}

describe("ReportDrilldownList", () => {
  it("opens the selected ticket by its ID from the desktop table", () => {
    const onOpenTicket = jest.fn();
    const renderer = create(React.createElement(ReportDrilldownList, {
      state: { kind: "ready", population: { kind: "Metric", metric: "breached" }, page: { rows: [ticket({ ticketId: 42 })], dataQuality: completeDataQuality() } },
      layoutMode: "desktop",
      onOpenTicket,
      onNext: jest.fn(),
      onPrevious: jest.fn(),
      onRetry: jest.fn(),
    }));
    const openButton = renderer.root.findAllByType(PrimaryButton)
      .find((button) => button.props.text === "Mở phiếu")!;

    openButton.props.onClick();

    expect(renderer.root.findByType(DataTable)).toBeDefined();
    expect(JSON.stringify(renderer.toJSON())).toContain("Critical");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Nghiêm trọng");
    expect(JSON.stringify(renderer.toJSON())).toContain("Đã quá hạn");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Breached");
    expect(onOpenTicket).toHaveBeenCalledWith(42);
  });

  it("renders the original Severity Level instead of the severity code", () => {
    const renderer = create(React.createElement(ReportDrilldownList, {
      state: { kind: "ready", population: { kind: "Metric", metric: "open" }, page: { rows: [ticket({ severityCode: "SVRT-15", severityLevelName: "High" })], dataQuality: completeDataQuality() } },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(), onNext: jest.fn(), onPrevious: jest.fn(), onRetry: jest.fn(),
    }));

    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain("High");
    expect(rendered).not.toContain("SVRT-15");
  });

  it("renders the ticket assignee column in the desktop table", () => {
    const row = ticket({ assigneeEmail: "owner@ctin.vn" });
    const renderer = create(React.createElement(ReportDrilldownList, {
      state: { kind: "ready", population: { kind: "Metric", metric: "open" }, page: { rows: [row], dataQuality: completeDataQuality() } },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(), onNext: jest.fn(), onPrevious: jest.fn(), onRetry: jest.fn(),
    }));
    const table = renderer.root.findByType(DataTable);
    const assigneeColumn = table.props.columns.find((column: { id: string }) => column.id === "assignee");

    expect(assigneeColumn).toMatchObject({ title: "Người xử lý", width: "170px" });
    expect(assigneeColumn.render(row)).toBe("owner@ctin.vn");
  });

  it("uses semantic cards instead of table columns in mobile mode", () => {
    const renderer = create(React.createElement(ReportDrilldownList, {
      state: { kind: "ready", population: { kind: "Metric", metric: "open" }, page: { rows: [ticket()], dataQuality: completeDataQuality() } },
      layoutMode: "mobile",
      onOpenTicket: jest.fn(),
      onNext: jest.fn(),
      onPrevious: jest.fn(),
      onRetry: jest.fn(),
    }));

    expect(renderer.root.findAllByType(DataTable)).toHaveLength(0);
    expect(renderer.root.findByProps({ "data-layout": "phase2-mobile" })).toBeDefined();
    expect(renderer.root.findAllByProps({ "data-report-row": "drilldown-card" })).toHaveLength(1);
    expect(JSON.stringify(renderer.toJSON())).toContain("Đang xử lý");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("In Progress");
  });

  it("shows an em dash when a ticket has no SLA status", () => {
    const renderer = create(React.createElement(ReportDrilldownList, {
      state: { kind: "ready", population: { kind: "Metric", metric: "open" }, page: { rows: [ticket({ slaStatus: undefined })], dataQuality: completeDataQuality() } },
      layoutMode: "desktop",
      onOpenTicket: jest.fn(), onNext: jest.fn(), onPrevious: jest.fn(), onRetry: jest.fn(),
    }));

    expect(JSON.stringify(renderer.toJSON())).toContain("—");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("N/A");
  });

  it("keeps the horizontal table region keyboard reachable and disables Previous on page one", () => {
    const onPrevious = jest.fn();
    const renderer = create(React.createElement(ReportDrilldownList, {
      state: { kind: "ready", population: { kind: "Metric", metric: "open" }, page: { rows: [ticket()], nextLink: "opaque-next", dataQuality: completeDataQuality() } },
      layoutMode: "tablet",
      canPrevious: false,
      onOpenTicket: jest.fn(),
      onNext: jest.fn(),
      onPrevious,
      onRetry: jest.fn(),
    }));
    const previous = renderer.root.findByProps({ "aria-label": "Trang trước" });
    const table = renderer.root.findByProps({ "data-report-region": "drilldown-table" });

    previous.props.onClick();

    expect(previous.props.disabled).toBe(true);
    expect(onPrevious).not.toHaveBeenCalled();
    expect(table.props).toMatchObject({ tabIndex: 0, "aria-label": "Danh sách phiếu, có thể cuộn ngang" });
    expect(renderer.root.findByProps({ className: "paginationInfo" }).children.join(""))
      .toBe("Hiển thị 1 - 1 / 1 phiếu");
    expect(renderer.root.findByProps({ className: "pageIndicator" }).children.join(""))
      .toBe("Trang 1 / 1");
    expect(renderer.root.findAllByType(Dropdown).find((control) => control.props.ariaLabel === "Số dòng mỗi trang")?.props.selectedKey).toBe(10);
  });

  it("focuses the mobile result only after a user retry finishes", () => {
    const focus = jest.fn();
    const onRetry = jest.fn();
    const population = { kind: "Metric", metric: "open" } as const;
    const common = {
      layoutMode: "mobile" as const,
      onOpenTicket: jest.fn(), onNext: jest.fn(), onPrevious: jest.fn(), onRetry,
    };
    const renderer = create(React.createElement(ReportDrilldownList, {
      ...common,
      state: { kind: "error", population, message: "REPORT_DETAIL_QUERY_FAILED" },
    }), {
      createNodeMock: (element) => element.props["data-focus-target"] === "drilldown-mobile" ? { focus } : {},
    });

    act(() => undefined);
    expect(focus).not.toHaveBeenCalled();
    act(() => { renderer.root.findByType(DefaultButton).props.onClick(); });
    act(() => { renderer.update(React.createElement(ReportDrilldownList, { ...common, state: { kind: "loading", population } })); });
    expect(focus).not.toHaveBeenCalled();
    act(() => { renderer.update(React.createElement(ReportDrilldownList, {
      ...common,
      state: { kind: "ready", population, page: { rows: [ticket()], dataQuality: completeDataQuality() } },
    })); });

    expect(renderer.root.findByProps({ "data-focus-target": "drilldown-mobile" }).props.tabIndex).toBe(-1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each(["open", "next", "retry"] as const)("focuses the empty result after a user %s transition", (transition) => {
    const focus = jest.fn();
    const population = { kind: "Metric", metric: "open" } as const;
    const common = {
      layoutMode: "desktop" as const,
      onOpenTicket: jest.fn(), onNext: jest.fn(), onPrevious: jest.fn(), onRetry: jest.fn(),
    };
    const initialState = transition === "open"
      ? { kind: "closed" as const }
      : transition === "next"
        ? { kind: "ready" as const, population, page: { rows: [ticket()], nextLink: "opaque-next", dataQuality: completeDataQuality() } }
        : { kind: "error" as const, population, message: "REPORT_DETAIL_QUERY_FAILED" };
    const renderer = create(React.createElement(ReportDrilldownList, {
      ...common,
      state: initialState,
    }), {
      createNodeMock: (element) => element.props["data-focus-target"] === "drilldown-empty" ? { focus } : {},
    });
    act(() => undefined);

    if (transition === "next") {
      act(() => { renderer.root.findByProps({ "aria-label": "Trang sau" }).props.onClick(); });
    } else if (transition === "retry") {
      act(() => { renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Thử lại danh sách")!.props.onClick(); });
    }
    act(() => { renderer.update(React.createElement(ReportDrilldownList, {
      ...common,
      state: { kind: "loading", population },
    })); });
    expect(focus).not.toHaveBeenCalled();
    act(() => { renderer.update(React.createElement(ReportDrilldownList, {
      ...common,
      state: { kind: "empty", population },
    })); });

    expect(renderer.root.findByProps({ "data-focus-target": "drilldown-empty" }).props.tabIndex).toBe(-1);
    expect(focus).toHaveBeenCalledTimes(1);
    act(() => { renderer.update(React.createElement(ReportDrilldownList, {
      ...common,
      state: { kind: "ready", population, page: { rows: [ticket()], dataQuality: completeDataQuality() } },
    })); });
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
