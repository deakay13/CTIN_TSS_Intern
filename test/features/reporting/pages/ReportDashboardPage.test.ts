import {
  DefaultButton,
  initializeIcons,
  PrimaryButton,
  ProgressIndicator,
  ResponsiveMode,
  setResponsiveMode,
} from "@fluentui/react";
import { Blob as NodeBlob } from "buffer";
import { readFileSync } from "fs";
import { resolve } from "path";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

const mockNavigate = jest.fn();
const mockOpenMetric = jest.fn().mockResolvedValue(undefined);

jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }));
jest.mock("file-saver", () => ({ saveAs: jest.fn() }));
jest.mock("../../../../src/features/reporting/viewmodels/useReportDashboardVM", () => ({
  useReportDashboardVM: jest.fn(),
}));
jest.mock("../../../../src/features/reporting/components/phase2/ReportPhase2Panel", () => {
  const ReactRuntime = require("react") as typeof React;
  return {
    __esModule: true,
    default: ReactRuntime.forwardRef((props: Record<string, unknown>, ref: React.ForwardedRef<unknown>) => {
      ReactRuntime.useImperativeHandle(ref, () => ({ openMetric: mockOpenMetric }));
      return ReactRuntime.createElement("mock-phase2", { ...props, "data-report-region": "phase2" });
    }),
  };
});
jest.mock("../../../../src/features/reporting/components/phase3/ReportPhase3Actions", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    const ReactRuntime = require("react") as typeof React;
    return ReactRuntime.createElement("mock-phase3", { ...props, "data-report-region": "phase3" });
  },
}));

import { saveAs } from "file-saver";
import {
  ReportDashboardPage,
  ReportDashboardView,
} from "../../../../src/features/reporting/pages/ReportDashboardPage";
import {
  useReportDashboardVM,
  type IReportDashboardServices,
  type IReportDashboardVM,
} from "../../../../src/features/reporting/viewmodels/useReportDashboardVM";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import type { IReportServices } from "../../../../src/features/reporting/services/ReportServiceBundle";
import type { IReportSavedViewAccess } from "../../../../src/features/reporting/domain/models/ReportSavedView";
import type {
  IReportExportArtifact,
  IReportExportDataset,
  IReportExportDatasetPort,
  IReportExportWriter,
} from "../../../../src/features/reporting/domain/models/ReportExport";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportPhase2Services } from "../../../../src/features/reporting/services/createReportPhase2Services";
import type { IReportPhase3Services } from "../../../../src/features/reporting/services/createReportPhase3Services";
import ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import ReportDrilldownList from "../../../../src/features/reporting/components/phase2/ReportDrilldownList";
import ReportKpiGridSkeleton from "../../../../src/features/reporting/components/ReportKpiGridSkeleton";
import ReportPhase2Skeleton from "../../../../src/features/reporting/components/phase2/ReportPhase2Skeleton";
import * as datePresets from "../../../../src/features/reporting/helpers/reportDatePresets";
import { options } from "../helpers/reportPhase2Fixtures";
import { renderHook } from "../../../helpers/renderHook";

const testDocument = globalThis.document as unknown as { body?: { getAttribute?: unknown } } | undefined;
if (testDocument?.body && typeof testDocument.body.getAttribute !== "function") {
  Object.assign(testDocument.body, { getAttribute: () => null });
}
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
const testWindow = globalThis.window as unknown as {
  FabricConfig?: unknown;
  setTimeout?: unknown;
  clearTimeout?: unknown;
  addEventListener?: unknown;
  removeEventListener?: unknown;
};
Object.assign(testWindow, {
  FabricConfig: { disableFocusRects: true },
  setTimeout: (callback: () => void) => { callback(); return 0; },
  clearTimeout: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});
if (typeof globalThis.Blob === "undefined") {
  Object.assign(globalThis, { Blob: NodeBlob });
}
if (typeof globalThis.AbortController === "undefined") {
  class AcceptanceAbortController {
    private readonly listeners: Array<() => void> = [];
    public readonly signal = {
      aborted: false,
      addEventListener: (type: string, listener: () => void): void => {
        if (type === "abort") this.listeners.push(listener);
      },
    } as unknown as AbortSignal;

    public abort(): void {
      (this.signal as unknown as { aborted: boolean }).aborted = true;
      this.listeners.forEach((listener) => listener());
    }
  }
  Object.assign(globalThis, { AbortController: AcceptanceAbortController });
}

const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-07-31T10:00:00.000Z"),
);

const styles = readFileSync(resolve(
  process.cwd(),
  "src/features/reporting/styles/ReportDashboardPage.module.scss",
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
  restoreAndApply: jest.fn().mockResolvedValue(undefined),
  retryOptions: jest.fn().mockResolvedValue(undefined),
  retryInitialLoad: jest.fn().mockResolvedValue(undefined),
  reload: jest.fn().mockResolvedValue(undefined),
  rebuild: jest.fn().mockResolvedValue(undefined),
  cancel: jest.fn(),
  ...overrides,
});

const findPrimaryButton = (renderer: ReactTestRenderer, text: string) => renderer.root
  .findAllByType(PrimaryButton)
  .find((button) => button.props.text === text)!;

const PHASE2_HOST = "mock-phase2" as unknown as React.ComponentType<Record<string, unknown>>;
const PHASE3_HOST = "mock-phase3" as unknown as React.ComponentType<Record<string, unknown>>;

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
  beforeEach(() => {
    jest.clearAllMocks();
  });
  it("applies a quick period with committed filters instead of an abandoned draft", () => {
    const appliedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
    const draftQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-B"] } };
    const vm = createVM({ appliedQuery, draftQuery });
    const renderer = create(React.createElement(ReportDashboardView, { vm }));
    const button = renderer.root.findByProps({ "aria-label": "Chọn kỳ báo cáo nhanh" })
      .findAllByType("button").find((item) => item.children.join("") === "Tháng trước")!;
    act(() => { button.props.onClick(); });
    expect(vm.updateDraftFilter).toHaveBeenCalledWith(appliedQuery.filter);
    expect(vm.updateDraftDateRange).toHaveBeenCalledTimes(1);
    expect(vm.apply).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });

  it("marks the requested month while the previously displayed period is still loading", () => {
    const vm = createVM();
    const renderer = create(React.createElement(ReportDashboardView, { vm }));
    const buttons = () => renderer.root.findByProps({ "aria-label": "Chọn kỳ báo cáo nhanh" }).findAllByType("button");
    act(() => { buttons().find((button) => button.children.join("") === "Tháng trước")!.props.onClick(); });
    act(() => { renderer.update(React.createElement(ReportDashboardView, { vm: { ...vm, isApplying: true } })); });
    expect(buttons().find((button) => button.children.join("") === "Tháng trước")!.props["aria-pressed"]).toBe(true);
    expect(buttons().find((button) => button.children.join("") === "Tháng này")!.props["aria-pressed"]).toBe(false);
    renderer.unmount();
  });

  it("replaces old KPI cards and report tables with skeletons while applying a filter", () => {
    const vm = createVM({ isApplying: true });
    const phase2 = React.createElement(PHASE2_HOST);
    const renderer = create(React.createElement(ReportDashboardView, { vm, phase2 }));

    expect(renderer.root.findAllByType(ReportKpiGridSkeleton)).toHaveLength(1);
    expect(renderer.root.findAllByType(ReportPhase2Skeleton)).toHaveLength(1);
    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined)).toHaveLength(0);
    expect(renderer.root.findAllByType(PHASE2_HOST)).toHaveLength(0);
    expect(textContent(renderer)).not.toContain("Đang cập nhật dữ liệu báo cáo");

    act(() => { renderer.update(React.createElement(ReportDashboardView, { vm: createVM(), phase2 })); });
    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined)).toHaveLength(9);
    expect(renderer.root.findAllByType(PHASE2_HOST)).toHaveLength(1);
    renderer.unmount();
  });

  it("retains the selected quarter when its range is identical to the month", () => {
    const range = query.dateRange;
    const presetMock = jest.spyOn(datePresets, "getQuickDatePresets").mockReturnValue([
      { key: "thisMonth", label: "Tháng này", getRange: () => range },
      { key: "thisQuarter", label: "Quý này", getRange: () => range },
    ]);
    try {
      const vm = createVM();
      const renderer = create(React.createElement(ReportDashboardView, { vm }));
      const buttons = () => renderer.root.findByProps({ "aria-label": "Chọn kỳ báo cáo nhanh" }).findAllByType("button");
      act(() => { buttons().find((button) => button.children.join("") === "Quý này")!.props.onClick(); });
      act(() => { renderer.update(React.createElement(ReportDashboardView, { vm: { ...vm, displayedQuery: { ...query, dateRange: { ...range } } } })); });
      expect(buttons().find((button) => button.children.join("") === "Quý này")!.props["aria-pressed"]).toBe(true);
      expect(buttons().find((button) => button.children.join("") === "Tháng này")!.props["aria-pressed"]).toBe(false);
      renderer.unmount();
    } finally {
      presetMock.mockRestore();
    }
  });
  it("renders the report title, applied period and all ten KPI cards", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));

    expect(renderer.root.findByType("h1").children).toContain("Tổng quan & Báo cáo");
    expect(textContent(renderer)).toContain("Từ 01/07/2026 đến 31/07/2026");
    expect(textContent(renderer)).toContain("Tính kết quả lúc:");
    expect(textContent(renderer)).toContain("31/07/2026 15:20");
    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined))
      .toHaveLength(10);
    expect(renderer.root.findByProps({ "data-metric": "breached" }).findByType("strong").children)
      .toContain("10");
    expect(renderer.root.findAllByProps({ role: "list" })).toHaveLength(3);
  });

  it("uses a consistent label-value format for every period badge", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));
    const labels = renderer.root.findAll((node) =>
      typeof node.type === "string" && typeof node.props.className === "string" &&
      node.props.className.indexOf("periodBadgeLabel") >= 0,
    ).map((node) => node.children.join(""));

    expect(labels).toEqual([
      "Kỳ báo cáo:",
      "Khoảng thời gian:",
      "Mốc chốt:",
      "Tính kết quả lúc:",
    ]);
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

    expect(textContent(renderer)).toContain("Từ 01/06/2026 đến 29/06/2026");
    expect(textContent(renderer)).not.toContain("Từ 15/06/2026 đến 14/07/2026");
    expect(textContent(renderer)).not.toContain("Từ 10/06/2026");
  });

  it("shows the last included date when the exclusive cutoff is midnight today", () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(Date.parse("2026-10-01T09:00:00.000Z"));
    try {
      const renderer = create(React.createElement(ReportDashboardView, { vm: createVM({
        displayedQuery: { ...query, dateRange: { ...query.dateRange,
          fromInclusive: "2026-08-31T17:00:00.000Z", toExclusive: "2026-09-30T17:00:00.000Z",
        } },
      }) }));
      expect(textContent(renderer)).toContain("Từ 01/09/2026 đến 30/09/2026");
    } finally { now.mockRestore(); }
  });

  it("uses a Fluent primary action with an accessible rebuild label", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));
    const action = findPrimaryButton(renderer, "Tính lại");

    expect(action.props.text).toBe("Tính lại");
    expect(action.props.iconProps).toEqual({ iconName: "Refresh" });
    expect(action.props.disabled).toBe(false);
  });

  it("keeps the rebuild label and spinning icon while calculating", () => {
    const vm = createVM({
      state: "calculating",
      progressLabel: "Đang tải phiếu hỗ trợ...",
      canRebuild: false,
      canCancel: true,
    });
    const renderer = create(React.createElement(ReportDashboardView, { vm }));

    const progress = renderer.root.findByType(ProgressIndicator);
    expect(progress.props.label).toBe("Đang tải phiếu hỗ trợ...");
    expect(progress.props.description).toBe("Vui lòng chờ lượt tính hiện tại hoàn tất.");
    expect(renderer.root.findAllByType(DefaultButton)
      .filter((button) => button.props.text === "Hủy tính toán")).toHaveLength(0);
    const action = findPrimaryButton(renderer, "Tính lại");
    expect(action.props.disabled).toBe(true);
    expect(action.props.iconProps.className).toEqual(expect.any(String));
  });

  it("keeps cached KPI visible without a skeleton while calculating", () => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({
        state: "calculating",
        progressLabel: "Đang tải phiếu hỗ trợ...",
        canRebuild: false,
        canCancel: true,
      }),
    }));

    expect(renderer.root.findAllByType(ReportKpiGridSkeleton)).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "data-metric": "new" })).toHaveLength(1);
  });

  it("shows a KPI skeleton while calculating without cached metrics", () => {
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({
        state: "calculating",
        metrics: undefined,
        generatedAt: undefined,
        canRebuild: false,
        canCancel: true,
      }),
    }));

    expect(renderer.root.findAllByType(ReportKpiGridSkeleton)).toHaveLength(1);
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
    expect(findPrimaryButton(renderer, "Tính lại").props.disabled).toBe(true);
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

  it("uses the initialization retry command from an error state", () => {
    const retryInitialLoad = jest.fn().mockResolvedValue(undefined);
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({
        state: "error",
        metrics: undefined,
        generatedAt: undefined,
        retryInitialLoad,
      }),
    }));

    const retry = renderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Thử lại")!;
    act(() => { retry.props.onClick(); });

    expect(retryInitialLoad).toHaveBeenCalledTimes(1);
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
    const action = findPrimaryButton(renderer, "Tính lại");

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
    expect(styles).toContain("min-height: 44px");
    expect(styles).toContain("overflow-x: hidden");
    expect(styles).toContain(".kpiAction:focus-visible");
  });

  it("keeps the current summary and rebuild action in DOM order across responsive layouts", () => {
    const renderer = create(React.createElement(ReportDashboardView, { vm: createVM() }));
    const nodes = renderer.root.findAll(() => true);
    const summary = renderer.root.findByProps({ id: "report-kpi-title" });
    const action = findPrimaryButton(renderer, "Tính lại");

    expect(nodes.indexOf(action)).toBeLessThan(nodes.indexOf(summary));
    expect(action.props.text).toBe("Tính lại");
    expect(styles).toContain("grid-template-columns: repeat(5, minmax(0, 1fr));");
    expect(styles).toContain("grid-template-columns: repeat(2, minmax(0, 1fr));");
    expect(styles).toContain("grid-template-columns: 1fr;");
  });

  it("renders exactly one independently labelled Phase 2 and Phase 3 child region", () => {
    const onMetricSelect = jest.fn();
    const phase2 = React.createElement("div", { "data-report-region": "phase2" }, "Lỗi Workload an toàn");
    const phase3 = React.createElement("div", { "data-report-region": "phase3" }, "Thao tác báo cáo");
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM(), phase2, phase3, onMetricSelect,
    }));

    expect(renderer.root.findAllByProps({ "data-report-region": "phase2" })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ "data-report-region": "phase3" })).toHaveLength(1);
    expect(renderer.root.findByProps({ "data-report-shell-region": "phase2" }).props["aria-labelledby"])
      .toBe("report-phase2-title");
    expect(renderer.root.findByProps({ "data-report-shell-region": "phase3" }).props["aria-labelledby"])
      .toBe("report-phase3-title");
    renderer.root.findByProps({ "data-metric": "breached" }).props.onClick();
    expect(onMetricSelect).toHaveBeenCalledWith("breached");
    expect(textContent(renderer)).toContain("Lỗi Workload an toàn");
    expect(textContent(renderer)).toContain("Thao tác báo cáo");
  });

  it("wires exact report queries, repeated KPI actions, safe ticket navigation, restore and artifact download", () => {
    const focusPhase3 = jest.fn();
    const displayedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
    const appliedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-B"] } };
    const vm = createVM({ displayedQuery, appliedQuery, options });
    (useReportDashboardVM as jest.Mock).mockReturnValue(vm);
    const services = {
      phase2: { marker: "phase2-services" },
      phase3: { marker: "phase3-services" },
    } as unknown as IReportServices;
    const access: IReportSavedViewAccess = {
      principalEmail: "reporter@ctin.vn", canShare: false, visibleSharedScopes: [],
    };
    const capabilities = { can: () => true } as unknown as import("../../../../src/features/reporting/services/ReportServiceBundle").IReportRuntimeAccess;
    const page = React.createElement(ReportDashboardPage, {
      services, access, capabilities, buildOwnerEmail: "reporter@ctin.vn",
    });
    const renderer = create(page, {
      createNodeMock: (element: React.ReactElement<Record<string, unknown>>) => (
        element.props["data-export-focus"] !== undefined ? { focus: focusPhase3 } : null
      ),
    });

    let phase2 = renderer.root.findByType(PHASE2_HOST);
    let phase3 = renderer.root.findByType(PHASE3_HOST);
    expect(phase2.props.query).toBe(displayedQuery);
    expect(phase3.props.savedViewsQuery).toBe(appliedQuery);
    expect(phase3.props.exportQuery).toBe(displayedQuery);
    expect(phase3.props.access).toBe(access);

    const breached = renderer.root.findByProps({ "data-metric": "breached" });
    breached.props.onClick();
    breached.props.onClick();
    expect(mockOpenMetric).toHaveBeenNthCalledWith(1, "breached");
    expect(mockOpenMetric).toHaveBeenNthCalledWith(2, "breached");

    phase2.props.onOpenTicket(17);
    phase2.props.onOpenTicket(0);
    phase2.props.onOpenTicket(1.5);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith("/tickets/17");

    const exportQuery = { ...displayedQuery, filter: { ...displayedQuery.filter, projectCodes: ["PRJ-A"] } };
    act(() => { phase2.props.onRequestExport("Customer", exportQuery); });
    phase3 = renderer.root.findByType(PHASE3_HOST);
    expect(phase3.props.reportType).toBe("Customer");
    expect(phase3.props.savedViewsQuery).toBe(appliedQuery);
    expect(phase3.props.exportQuery).toBe(exportQuery);
    expect(renderer.root.findByProps({ "data-export-focus": true }).props.tabIndex).toBe(-1);
    expect(focusPhase3).toHaveBeenCalledTimes(1);

    phase3.props.onRestore(displayedQuery);
    expect(vm.restoreAndApply).toHaveBeenCalledWith(displayedQuery);

    const artifact = {
      fileName: "rep-customer.csv",
      mimeType: "text/csv;charset=utf-8",
      bytes: new Uint8Array([1, 2, 3]),
    };
    phase3.props.onDownload(artifact);
    expect(saveAs).toHaveBeenCalledTimes(1);
    const [blob, fileName] = (saveAs as unknown as jest.Mock).mock.calls[0] as [Blob, string];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe(artifact.mimeType);
    expect(blob.size).toBe(3);
    expect(fileName).toBe(artifact.fileName);

    phase2 = renderer.root.findByType(PHASE2_HOST);
    expect(phase2.props.query).toBe(displayedQuery);

    const nextAppliedQuery = {
      ...appliedQuery,
      filter: { ...appliedQuery.filter, customerCodes: ["CUS-C"] },
    };
    const nextVm = createVM({ displayedQuery, appliedQuery: nextAppliedQuery, options });
    (useReportDashboardVM as jest.Mock).mockReturnValue(nextVm);
    renderer.update(React.createElement(ReportDashboardPage, {
      services, access, buildOwnerEmail: "reporter@ctin.vn",
    }));
    phase3 = renderer.root.findByType(PHASE3_HOST);
    expect(phase3.props.reportType).toBe("Customer");
    expect(phase3.props.savedViewsQuery).toBe(nextAppliedQuery);
    expect(phase3.props.exportQuery).toBe(exportQuery);
    act(() => undefined);
  });

  it("renders a safe local placeholder until integrated filter options are available", () => {
    (useReportDashboardVM as jest.Mock).mockReturnValue(createVM({ options: undefined }));
    const services = { phase2: {}, phase3: {} } as unknown as IReportServices;
    const renderer = create(React.createElement(ReportDashboardPage, {
      services,
      access: { principalEmail: "reporter@ctin.vn", canShare: false, visibleSharedScopes: [] },
      buildOwnerEmail: "reporter@ctin.vn",
    }));

    expect(textContent(renderer)).toContain("Đang chuẩn bị dữ liệu chi tiết và thao tác báo cáo...");
    expect(renderer.root.findAllByType(PHASE2_HOST)).toHaveLength(0);
    expect(renderer.root.findAllByType(PHASE3_HOST)).toHaveLength(0);
  });
});

const ActualReportPhase2Panel = jest.requireActual<
typeof import("../../../../src/features/reporting/components/phase2/ReportPhase2Panel")
>("../../../../src/features/reporting/components/phase2/ReportPhase2Panel").default;
const ActualReportPhase3Actions = jest.requireActual<
typeof import("../../../../src/features/reporting/components/phase3/ReportPhase3Actions")
>("../../../../src/features/reporting/components/phase3/ReportPhase3Actions").default;

const pending = <T,>(): Promise<T> => new Promise<T>(() => undefined);
const createPhase2Services = (loadPage: jest.Mock, workloadLoad = jest.fn(() => pending())):
IReportPhase2Services => ({
  drilldown: {
    loadPage,
    loadSlaRisk: jest.fn(() => pending()),
  },
  workload: { load: workloadLoad },
  customerProject: { load: jest.fn(() => pending()) },
  slaTimeline: { load: jest.fn(() => pending()) },
} as unknown as IReportPhase2Services);

describe("ReportDashboardPage cross-lane acceptance", () => {
  it("passes KPI selection into real Lane A with the exact displayed query", async () => {
    const displayedQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-A"] },
    };
    const loadPage = jest.fn().mockResolvedValue({ rows: [] });
    const phase2Services = createPhase2Services(loadPage);
    const phase2Ref = React.createRef<import("../../../../src/features/reporting/components/phase2/ReportPhase2Panel").IReportPhase2PanelHandle>();
    const phase2 = React.createElement(ActualReportPhase2Panel, {
      onOpenTicket: jest.fn(), options, query: displayedQuery, ref: phase2Ref,
      services: phase2Services, viewportWidth: 1025,
    });
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({ displayedQuery, options }),
      phase2,
      onMetricSelect: (metric) => { void phase2Ref.current?.openMetric(metric); },
    }));

    await act(async () => {
      renderer.root.findByProps({ "data-metric": "breached" }).props.onClick();
      await Promise.resolve();
    });

    expect(loadPage).toHaveBeenCalledWith(expect.objectContaining({
      query: displayedQuery,
      population: { kind: "Metric", metric: "breached" },
    }));
  });

  it("closes a real Lane A drilldown on filter change and ignores its stale completion", async () => {
    let finishOld!: (value: { rows: readonly [] }) => void;
    const oldOperation = new Promise<{ rows: readonly [] }>((resolveOld) => { finishOld = resolveOld; });
    const loadPage = jest.fn().mockReturnValue(oldOperation);
    const phase2Services = createPhase2Services(loadPage);
    const phase2Ref = React.createRef<import("../../../../src/features/reporting/components/phase2/ReportPhase2Panel").IReportPhase2PanelHandle>();
    const queryA = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
    const queryB = { ...query, filter: { ...query.filter, projectCodes: ["PRJ-A"] } };
    const renderView = (displayedQuery: IReportQuery) => React.createElement(ReportDashboardView, {
      vm: createVM({ displayedQuery, options }),
      phase2: React.createElement(ActualReportPhase2Panel, {
        onOpenTicket: jest.fn(), options, query: displayedQuery, ref: phase2Ref,
        services: phase2Services, viewportWidth: 1025,
      }),
      onMetricSelect: (metric: Parameters<NonNullable<React.ComponentProps<typeof ReportDashboardView>["onMetricSelect"]>>[0]) => {
        void phase2Ref.current?.openMetric(metric);
      },
    });
    const renderer = create(renderView(queryA));

    act(() => { renderer.root.findByProps({ "data-metric": "open" }).props.onClick(); });
    const staleSignal = loadPage.mock.calls[0][0].signal as AbortSignal;
    expect(renderer.root.findByType(ReportDrilldownList).props.state.kind).toBe("loading");

    act(() => { renderer.update(renderView(queryB)); });
    expect(staleSignal.aborted).toBe(true);
    expect(renderer.root.findByType(ReportDrilldownList).props.state.kind).toBe("closed");

    await act(async () => {
      finishOld({ rows: [] });
      await oldOperation;
    });
    expect(renderer.root.findByType(ReportDrilldownList).props.state.kind).toBe("closed");
  });

  it("keeps summary, Saved Views and export mounted when real Workload loading fails", async () => {
    const workloadLoad = jest.fn().mockRejectedValue(new Error("workload unavailable"));
    const phase2Services = createPhase2Services(jest.fn(() => pending()), workloadLoad);
    const phase3Services = {
      savedViews: {
        list: jest.fn(() => pending()), create: jest.fn(), update: jest.fn(), restore: jest.fn(),
      },
      export: { prepare: jest.fn(), export: jest.fn() },
    } as unknown as IReportPhase3Services;
    const access: IReportSavedViewAccess = {
      principalEmail: "reporter@ctin.vn", canShare: false, visibleSharedScopes: [],
    };
    const renderer = create(React.createElement(ReportDashboardView, {
      vm: createVM({ options }),
      phase2: React.createElement(ActualReportPhase2Panel, {
        onOpenTicket: jest.fn(), options, query, services: phase2Services, viewportWidth: 1025,
      }),
      phase3: React.createElement(ActualReportPhase3Actions, {
        access, exportQuery: query, onDownload: jest.fn(), onRestore: jest.fn(), options,
        savedViewsQuery: query,
        services: phase3Services, viewportWidth: 1025,
      }),
    }));

    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(textContent(renderer)).toContain("Không thể tải khối lượng công việc");
    expect(renderer.root.findAll((node) => node.props["data-metric"] !== undefined)).toHaveLength(10);
    expect(renderer.root.findByProps({ "data-report-region": "phase3" })).toBeDefined();
    expect(textContent(renderer)).toContain("Bộ lọc đã lưu");
    expect(renderer.root.findAllByType(PrimaryButton)
      .some((button) => button.props.text === "Xuất")).toBe(true);
  });

  it("restores a Saved View through the real Dashboard VM into one draft/applied/displayed query", async () => {
    const metrics = createVM().metrics!;
    const dashboardLoad = jest.fn().mockImplementation(async (candidate: IReportQuery) => ({
      state: "ready",
      metrics,
      record: {
        id: 1, etag: '"1"', cacheKey: `REP1:${"a".repeat(64)}`,
        periodKey: "2026-07", buildStatus: "Ready",
        envelope: {
          schemaVersion: 1,
          query: candidate,
          result: {
            generatedAt: "2026-08-01T00:00:00.000Z",
            sourceCounts: { tickets: 10, relatedRows: 10 }, metrics,
          },
        },
      },
    }));
    const services: IReportDashboardServices = {
      dashboard: { load: dashboardLoad },
      rebuild: { rebuild: jest.fn().mockResolvedValue({ state: "ready", metrics }) },
      query: new ReportQueryService(),
      filterOptions: {
        loadSettled: jest.fn().mockResolvedValue({ options, errors: {} }),
        resolve: jest.fn(),
      },
    };
    const actualUseDashboardVM = jest.requireActual<
    typeof import("../../../../src/features/reporting/viewmodels/useReportDashboardVM")
    >("../../../../src/features/reporting/viewmodels/useReportDashboardVM").useReportDashboardVM;
    const hook = await renderHook(actualUseDashboardVM, {
      services, buildOwnerEmail: "reporter@ctin.vn",
      now: () => new Date("2026-08-01T10:00:00.000Z"),
    });
    const savedQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-A"] },
    };

    await act(async () => { await hook.getResult().restoreAndApply(savedQuery); });

    const loadedQuery = dashboardLoad.mock.calls[dashboardLoad.mock.calls.length - 1][0];
    expect(hook.getResult().draftQuery).toBe(loadedQuery);
    expect(hook.getResult().appliedQuery).toBe(loadedQuery);
    expect(hook.getResult().displayedQuery).toBe(loadedQuery);
    expect(loadedQuery.filter.customerCodes).toEqual(["CUS-A"]);
    hook.unmount();
  });

  it.each(["Workload", "Customer"] as const)(
    "keeps the exact counted query identity for %s dataset load",
    async (reportType) => {
      const dataset: IReportExportDataset = {
        columns: [{ key: "value", label: "Giá trị" }], rows: [{ value: 1 }],
      };
      const artifact: IReportExportArtifact = {
        fileName: "report.csv", mimeType: "text/csv", bytes: new Uint8Array([1]),
      };
      const datasetPort: jest.Mocked<IReportExportDatasetPort> = {
        count: jest.fn().mockResolvedValue(1), load: jest.fn().mockResolvedValue(dataset),
      };
      const excelWriter: jest.Mocked<IReportExportWriter> = { write: jest.fn().mockResolvedValue(artifact) };
      const service = new ReportExportService(datasetPort, excelWriter, jest.fn(), 100);
      const preparation = await service.prepare({ reportType, query, format: "csv" });
      if (preparation.kind !== "confirm") throw new Error("expected confirmation");
      await service.export(preparation.request);

      expect(datasetPort.count.mock.calls[0][0].query)
        .toBe(datasetPort.load.mock.calls[0][0].query);
      expect(datasetPort.count.mock.calls[0][0].reportType).toBe(reportType);
      expect(datasetPort.load.mock.calls[0][0].reportType).toBe(reportType);
      expect(excelWriter.write).toHaveBeenCalledWith(reportType, dataset);
    },
  );

  it("denies export before dataset count/load or either writer can run", async () => {
    const datasetPort: jest.Mocked<IReportExportDatasetPort> = {
      count: jest.fn(), load: jest.fn(),
    };
    const excelWriter: jest.Mocked<IReportExportWriter> = { write: jest.fn() };
    const deny = jest.fn().mockRejectedValue(new Error("REPORT_EXPORT_PERMISSION_UNAVAILABLE"));
    const service = new ReportExportService(datasetPort, excelWriter, deny, 100);

    await expect(service.prepare({ reportType: "Workload", query, format: "csv" }))
      .rejects.toThrow("REPORT_EXPORT_PERMISSION_UNAVAILABLE");

    expect(deny).toHaveBeenCalledWith("report.export");
    expect(datasetPort.count).not.toHaveBeenCalled();
    expect(datasetPort.load).not.toHaveBeenCalled();
    expect(excelWriter.write).not.toHaveBeenCalled();
    expect(excelWriter.write).not.toHaveBeenCalled();
  });
});
