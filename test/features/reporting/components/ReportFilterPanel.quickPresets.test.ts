jest.mock("../../../../src/core/ui", () => {
  const ReactRenderer = require("react");
  return {
    DateField: () => null,
    MultiSelectDropdown: () => null,
    SidePanel: ({ children, footer }: { readonly children?: unknown; readonly footer?: unknown }) =>
      ReactRenderer.createElement("side-panel", undefined, children, footer),
  };
});

import { initializeIcons } from "@fluentui/react";
import { readFileSync } from "fs";
import { resolve } from "path";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ReportFilterPanel from "../../../../src/features/reporting/components/ReportFilterPanel";
import type { IReportDashboardVM } from "../../../../src/features/reporting/viewmodels/useReportDashboardVM";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";

initializeIcons(undefined, { disableWarnings: true });

const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-08-12T10:00:00.000Z"),
);
const RENDERED_AT = "2026-08-12T10:00:00.000Z";
const CLICKED_AT = "2026-08-12T10:12:00.000Z";
const OriginalDate = Date;
let currentTime = RENDERED_AT;

const TestDate = function (...args: unknown[]): Date {
  return Reflect.construct(OriginalDate, args.length ? args : [currentTime]) as Date;
} as unknown as DateConstructor;
Object.setPrototypeOf(TestDate, OriginalDate);
Object.defineProperty(TestDate, "prototype", { value: OriginalDate.prototype });
TestDate.now = () => OriginalDate.parse(currentTime);
const styles = readFileSync(resolve(
  process.cwd(),
  "src/features/reporting/styles/ReportDashboardPage.module.scss",
), "utf8");

const createVM = (): IReportDashboardVM => ({
  query,
  draftQuery: query,
  appliedQuery: query,
  displayedQuery: query,
  options: undefined,
  optionErrors: {},
  isApplying: false,
  isLoadingOptions: false,
  metrics: undefined,
  state: "ready",
  generatedAt: undefined,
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
});

const renderPanel = (vm: IReportDashboardVM): ReactTestRenderer => create(
  React.createElement(ReportFilterPanel, { vm, isOpen: true, onDismiss: jest.fn() }),
);

const findPresetButtons = (renderer: ReactTestRenderer) => renderer.root
  .findByProps({ role: "group", "aria-label": "Chọn nhanh khoảng thời gian" })
  .findAllByType("button");

const findPresetButton = (renderer: ReactTestRenderer, label: string) => findPresetButtons(renderer)
  .find((button) => button.children.join("") === label);

describe("ReportFilterPanel quick date presets", () => {
  it("follows the header quarter choice and resets to the current month", () => {
    currentTime = CLICKED_AT;
    globalThis.Date = TestDate as DateConstructor;
    const vm = createVM();
    const renderer = create(React.createElement(ReportFilterPanel, {
      vm, isOpen: true, onDismiss: jest.fn(), appliedPresetKey: "thisQuarter",
    }));
    expect(findPresetButton(renderer, "Quý này")!.props["aria-pressed"]).toBe(true);
    const reset = renderer.root.findAll((node) => node.props.text === "Xóa bộ lọc" && typeof node.props.onClick === "function")[0];
    expect(reset.props.disabled).toBe(false);
    act(() => { reset.props.onClick(); });
    expect(vm.updateDraftDateRange).toHaveBeenLastCalledWith({
      fromInclusive: "2026-07-31T17:00:00.000Z", toExclusive: CLICKED_AT, timeZone: "Asia/Ho_Chi_Minh",
    });
    renderer.unmount();
  });
  beforeEach(() => {
    currentTime = RENDERED_AT;
    globalThis.Date = TestDate as DateConstructor;
  });
  afterEach(() => { globalThis.Date = OriginalDate; });
  it.each([
    ["Tháng này", "2026-07-31T17:00:00.000Z", CLICKED_AT],
    ["Tháng trước", "2026-06-30T17:00:00.000Z", "2026-07-31T17:00:00.000Z"],
    ["Quý này", "2026-06-30T17:00:00.000Z", CLICKED_AT],
    ["Từ đầu năm", "2025-12-31T17:00:00.000Z", CLICKED_AT],
    ["30 ngày qua", "2026-07-13T17:00:00.000Z", CLICKED_AT],
  ])(
    "publishes the valid UTC+7 range for %s when clicked",
    (label, fromInclusive, toExclusive) => {
      try {
        const vm = createVM();
        const renderer = renderPanel(vm);
        const preset = findPresetButton(renderer, label);

        currentTime = CLICKED_AT;
        act(() => { preset!.props.onClick(); });

        expect(vm.updateDraftDateRange).toHaveBeenLastCalledWith({
          fromInclusive,
          toExclusive,
          timeZone: "Asia/Ho_Chi_Minh",
        });
        expect(Date.parse(toExclusive)).toBeLessThanOrEqual(Date.parse(CLICKED_AT));
      } finally {
        globalThis.Date = OriginalDate;
      }
    },
  );

  it("uses the Vietnamese year-to-date label and exposes the selected preset", () => {
    currentTime = CLICKED_AT;
    try {
      const renderer = renderPanel(createVM());

      expect(findPresetButtons(renderer).map((button) => button.children.join(""))).toEqual([
        "Tháng này",
        "Tháng trước",
        "Quý này",
        "Từ đầu năm",
        "30 ngày qua",
      ]);
      expect(findPresetButton(renderer, "30 ngày qua")!.props["aria-pressed"]).toBe(false);
      expect(findPresetButton(renderer, "Từ đầu năm")!.props["aria-pressed"]).toBe(false);

      act(() => { findPresetButton(renderer, "Từ đầu năm")!.props.onClick(); });
      const selectedRange = { fromInclusive: "2025-12-31T17:00:00.000Z", toExclusive: CLICKED_AT, timeZone: "Asia/Ho_Chi_Minh" as const };
      act(() => { renderer.update(React.createElement(ReportFilterPanel, {
        vm: { ...createVM(), draftQuery: { ...query, dateRange: selectedRange } }, isOpen: true, onDismiss: jest.fn(),
      })); });

      expect(findPresetButton(renderer, "Từ đầu năm")!.props["aria-pressed"]).toBe(true);
      expect(findPresetButton(renderer, "30 ngày qua")!.props["aria-pressed"]).toBe(false);
    } finally {
      globalThis.Date = OriginalDate;
    }
  });

  it("declares accessible preset layouts for desktop, tablet, and mobile", () => {
    expect(styles).toContain("min-height: 44px");
    expect(styles).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(styles).toContain("@media (max-width: 768px)");
    expect(styles).toContain("gap: 8px;");
    expect(styles).toContain("flex: 1 1 calc(50% - 4px);");
    expect(styles).toContain("min-height: 44px");
    expect(styles).toContain("touch-action: manipulation;");
    expect(styles).toContain("&:focus-visible");
  });

  it("shows the last included date for a cutoff at midnight today", () => {
    currentTime = "2026-10-01T10:00:00.000Z";
    const dateRange = {
      fromInclusive: "2026-08-31T17:00:00.000Z",
      toExclusive: "2026-09-30T17:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh" as const,
    };
    const vm = createVM();
    const renderer = renderPanel({ ...vm, draftQuery: { ...query, dateRange } });
    expect(renderer.root.findByProps({ label: "Đến ngày" }).props.value).toBe("30/09/2026");
    renderer.unmount();
  });
});
