import {
  DefaultButton,
  initializeIcons,
  PrimaryButton,
  ProgressIndicator,
  ResponsiveMode,
  setResponsiveMode,
} from "@fluentui/react";
import { readFileSync } from "fs";
import { resolve } from "path";
import * as React from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";

import { ReportDashboardView } from "../../../../src/features/reporting/pages/ReportDashboardPage";
import type { IReportDashboardVM } from "../../../../src/features/reporting/viewmodels/useReportDashboardVM";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";

initializeIcons(undefined, { disableWarnings: true });
setResponsiveMode(ResponsiveMode.large);

if (typeof globalThis.window === "undefined") {
  Object.assign(globalThis, {
    window: {
      clearTimeout,
      setTimeout,
    },
  });
}

const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-07-31T10:00:00.000Z"),
);

const styles = readFileSync(resolve(
  process.cwd(),
  "src/features/reporting/pages/ReportDashboardPage.module.scss",
), "utf8");

const createVM = (
  overrides: Partial<IReportDashboardVM> = {},
): IReportDashboardVM => ({
  query,
  draftQuery: query,
  appliedQuery: query,
  displayedQuery: query,
  options: undefined,
  optionErrors: {},
  isApplying: false,
  isLoadingOptions: false,
  metrics: {
    new: 1,
    open: 2,
    inProgress: 3,
    waiting: 4,
    resolved: 5,
    closed: 6,
    critical: 7,
    unassigned: 8,
    atRisk: 9,
    breached: 10,
  },
  state: "ready",
  generatedAt: "2026-07-31T08:20:00.000Z",
  canRebuild: true,
  canCancel: false,
  updateDraftFilter: jest.fn(),
  updateDraftDateRange: jest.fn(),
  apply: jest.fn().mockResolvedValue(undefined),
  retryOptions: jest.fn().mockResolvedValue(undefined),
  reload: jest.fn().mockResolvedValue(undefined),
  rebuild: jest.fn().mockResolvedValue(undefined),
  cancel: jest.fn(),
  ...overrides,
});

const findPrimaryButton = (renderer: ReactTestRenderer, text: string) => renderer.root
  .findAllByType(PrimaryButton)
  .find((button) => button.props.text === text)!;

const textContent = (renderer: ReactTestRenderer): string => {
  const visit = (value: unknown): string => {
    if (typeof value === "string" || typeof value === "number") return String(value);
    if (Array.isArray(value)) return value.map(visit).join(" ");
    if (typeof value === "object" && value !== null && "children" in value) {
      return visit((value as { children?: unknown }).children);
    }
    return "";
  };
  return visit(renderer.toJSON());
};

describe("ReportDashboardPage", () => {
  it("renders the report title, applied period and all ten KPI cards", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));

    expect(renderer.root.findByType("h1").children).toContain("Tổng quan báo cáo");
    expect(textContent(renderer)).toContain("Từ 01/07/2026 đến trước 31/07/2026");
    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined))
      .toHaveLength(10);
    expect(renderer.root.findByProps({ "data-metric": "breached" }).findByType("strong").children)
      .toContain("10");
    expect(renderer.root.findByProps({ "data-layout": "responsive-kpi-grid" }).props.role)
      .toBe("list");
  });

  it("keeps the displayed period aligned to the query that produced the visible KPI data", () => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({
        draftQuery: {
          ...query,
          dateRange: {
            ...query.dateRange,
            fromInclusive: "2026-06-09T17:00:00.000Z",
          },
        },
        appliedQuery: {
          ...query,
          dateRange: {
            ...query.dateRange,
            fromInclusive: "2026-06-14T17:00:00.000Z",
            toExclusive: "2026-07-14T17:00:00.000Z",
          },
        },
        displayedQuery: {
          ...query,
          dateRange: {
            ...query.dateRange,
            fromInclusive: "2026-05-31T17:00:00.000Z",
            toExclusive: "2026-06-29T17:00:00.000Z",
          },
        },
      }),
    }));

    expect(textContent(renderer)).toContain("Từ 01/06/2026 đến trước 30/06/2026");
    expect(textContent(renderer)).not.toContain("Từ 15/06/2026 đến trước 15/07/2026");
    expect(textContent(renderer)).not.toContain("Từ 10/06/2026");
  });

  it("uses a Fluent primary action with an accessible rebuild label", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));
    const action = findPrimaryButton(renderer, "Tính lại báo cáo");

    expect(action.props.text).toBe("Tính lại báo cáo");
    expect(action.props.iconProps).toEqual({ iconName: "Refresh" });
    expect(action.props.disabled).toBe(false);
  });

  it("disables rebuilding and keeps progress plus cancellation visible while calculating", () => {
    const vm = createVM({
      state: "calculating",
      progressLabel: "Đang tải phiếu hỗ trợ...",
      canRebuild: false,
      canCancel: true,
    });
    const renderer = create(React.createElement(ReportDashboardView, { vm }));

    const progress = renderer.root.findByType(ProgressIndicator);
    expect(progress.props.label).toBe("Đang tải phiếu hỗ trợ...");
    expect(progress.props.description).toBe("Bạn có thể hủy nếu không muốn tiếp tục chờ.");
    expect(renderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Hủy tính toán")?.props.text).toBe("Hủy tính toán");
    expect(renderer.root.findAllByType(PrimaryButton)
      .filter((button) => button.props.text === "Tính lại báo cáo")).toHaveLength(0);
  });

  it("shows a passive concurrent-build state without a cancel action", () => {
    const vm = createVM({
      state: "calculating",
      progressLabel: "Báo cáo đang được tính bởi một người dùng khác.",
      canRebuild: false,
      canCancel: false,
    });
    const renderer = create(React.createElement(ReportDashboardView, { vm }));

    expect(renderer.root.findByType(ProgressIndicator).props.description)
      .toBe("Vui lòng chờ lượt tính hiện tại hoàn tất.");
    expect(renderer.root.findAllByType(DefaultButton)
      .filter((button) => button.props.text === "Hủy tính toán")).toHaveLength(0);
    expect(findPrimaryButton(renderer, "Tính lại báo cáo").props.disabled).toBe(true);
  });

  it("renders stale status as passive metadata with the last generated time", () => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({ state: "stale", error: "Mất kết nối SharePoint" }),
    }));
    const status = renderer.root.findByProps({ "data-report-status": "stale" });

    expect(status.type).toBe("span");
    expect(status.props.role).toBe("status");
    expect(textContent(renderer)).toContain("Kết quả gần nhất có thể đã cũ");
    expect(textContent(renderer)).toContain("31/07/2026 15:20");
  });

  it.each([
    ["empty" as const, undefined, "Chưa có kết quả báo cáo cho bộ lọc này."],
    ["error" as const, "CACHE_INVALID", "Không thể tải báo cáo."],
  ])("exposes retry for the %s state", (state, error, message) => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({ state, error, metrics: undefined, generatedAt: undefined }),
    }));

    expect(textContent(renderer)).toContain(message);
    const retryActions = renderer.root.findAllByType(DefaultButton)
      .filter((button) => button.props.text === "Thử lại");
    expect(retryActions.length).toBeGreaterThan(0);
    expect(retryActions[0].props.className).toContain("retryAction");
  });

  it("never exposes an unknown raw service error", () => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({ state: "stale", error: "Network request failed" }),
    }));

    expect(textContent(renderer)).toContain("Không thể cập nhật báo cáo. Vui lòng thử lại.");
    expect(textContent(renderer)).not.toContain("Network request failed");
  });

  it("keeps passive status and active action as different semantic elements", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));
    const status = renderer.root.findByProps({ "data-report-status": "ready" });
    const action = findPrimaryButton(renderer, "Tính lại báo cáo");

    expect(status.type).toBe("span");
    expect(status.props.role).toBe("status");
    expect(action.type).toBe(PrimaryButton);
    expect(action.props.onClick).toEqual(expect.any(Function));
  });

  it("composes the responsive filter panel before the KPI grid", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));
    const layouts = renderer.root.findAll((node) => node.props["data-layout"] !== undefined)
      .map((node) => node.props["data-layout"]);

    expect(layouts).toContain("report-filter-panel");
    expect(layouts.indexOf("report-filter-panel"))
      .toBeLessThan(layouts.indexOf("responsive-kpi-grid"));
  });

  it("keeps true zero KPI values visible", () => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({
        metrics: {
          new: 0,
          open: 0,
          inProgress: 0,
          waiting: 0,
          resolved: 0,
          closed: 0,
          critical: 0,
          unassigned: 0,
          atRisk: 0,
          breached: 0,
        },
      }),
    }));

    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined)
      .map((card) => card.findByType("strong").children[0])).toEqual(new Array(10).fill("0"));
  });

  it("guides a cache-missing filter without fabricating KPI values", () => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({ state: "empty", metrics: undefined, generatedAt: undefined }),
    }));

    expect(textContent(renderer)).toContain(
      "Chưa có kết quả báo cáo cho bộ lọc này. Hãy tính lại để tạo số liệu.",
    );
    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined)).toHaveLength(0);
  });

  it("declares mobile, tablet and desktop responsive checkpoints", () => {
    expect(styles).toContain("@media (max-width: 768px)");
    expect(styles).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(styles).toContain("@media (min-width: 1025px)");
  });
});
