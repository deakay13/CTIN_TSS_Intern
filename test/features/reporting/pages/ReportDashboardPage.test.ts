import {
  DefaultButton,
  initializeIcons,
  PrimaryButton,
  ProgressIndicator,
} from "@fluentui/react";
import * as React from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";

import { ReportDashboardView } from "../../../../src/features/reporting/pages/ReportDashboardPage";
import type { IReportDashboardVM } from "../../../../src/features/reporting/viewmodels/useReportDashboardVM";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";

initializeIcons(undefined, { disableWarnings: true });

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

const createVM = (
  overrides: Partial<IReportDashboardVM> = {},
): IReportDashboardVM => ({
  query,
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
  reload: jest.fn().mockResolvedValue(undefined),
  rebuild: jest.fn().mockResolvedValue(undefined),
  cancel: jest.fn(),
  ...overrides,
});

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
  it("renders the report title, fixed period and all ten KPI cards", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));

    expect(renderer.root.findByType("h1").children).toContain("Tổng quan báo cáo");
    expect(textContent(renderer)).toContain("30 ngày hoàn tất gần nhất");
    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined))
      .toHaveLength(10);
    expect(renderer.root.findByProps({ "data-metric": "breached" }).findByType("strong").children)
      .toContain("10");
    expect(renderer.root.findByProps({ "data-layout": "responsive-kpi-grid" }).props.role)
      .toBe("list");
  });

  it("uses a Fluent primary action with an accessible rebuild label", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));
    const action = renderer.root.findByType(PrimaryButton);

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
    expect(renderer.root.findByType(DefaultButton).props.text).toBe("Hủy tính toán");
    expect(renderer.root.findAllByType(PrimaryButton)).toHaveLength(0);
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
    expect(renderer.root.findByType(PrimaryButton).props.disabled).toBe(true);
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
    ["empty" as const, undefined, "Chưa có dữ liệu báo cáo."],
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
    const action = renderer.root.findByType(PrimaryButton);

    expect(status.type).toBe("span");
    expect(status.props.role).toBe("status");
    expect(action.type).toBe(PrimaryButton);
    expect(action.props.onClick).toEqual(expect.any(Function));
  });
});
