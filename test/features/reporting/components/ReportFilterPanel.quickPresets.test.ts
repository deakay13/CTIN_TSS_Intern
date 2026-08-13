jest.mock("../../../../src/core/ui", () => {
  const ReactRenderer = require("react");
  return {
    DateField: () => null,
    MultiSelectDropdown: () => null,
    SidePanel: ({ children }: { readonly children?: unknown }) =>
      ReactRenderer.createElement("side-panel", undefined, children),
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
const styles = readFileSync(resolve(
  process.cwd(),
  "src/features/reporting/pages/ReportDashboardPage.module.scss",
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
  it.each([
    ["Tháng này", "2026-07-31T17:00:00.000Z", CLICKED_AT],
    ["Tháng trước", "2026-06-30T17:00:00.000Z", "2026-07-31T17:00:00.000Z"],
    ["Quý này", "2026-06-30T17:00:00.000Z", CLICKED_AT],
    ["Từ đầu năm", "2025-12-31T17:00:00.000Z", CLICKED_AT],
    ["30 ngày qua", "2026-07-13T17:00:00.000Z", CLICKED_AT],
  ])(
    "publishes the valid UTC+7 range for %s when clicked",
    (label, fromInclusive, toExclusive) => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(RENDERED_AT));
      try {
        const vm = createVM();
        const renderer = renderPanel(vm);
        const preset = findPresetButton(renderer, label);

        jest.setSystemTime(new Date(CLICKED_AT));
        act(() => { preset!.props.onClick(); });

        expect(vm.updateDraftDateRange).toHaveBeenLastCalledWith({
          fromInclusive,
          toExclusive,
          timeZone: "Asia/Ho_Chi_Minh",
        });
        expect(Date.parse(toExclusive)).toBeLessThanOrEqual(Date.parse(CLICKED_AT));
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it("uses the Vietnamese year-to-date label and exposes the selected preset", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(CLICKED_AT));
    try {
      const renderer = renderPanel(createVM());

      expect(findPresetButtons(renderer).map((button) => button.children.join(""))).toEqual([
        "Tháng này",
        "Tháng trước",
        "Quý này",
        "Từ đầu năm",
        "30 ngày qua",
      ]);
      expect(findPresetButton(renderer, "30 ngày qua")!.props["aria-pressed"]).toBe(true);
      expect(findPresetButton(renderer, "Từ đầu năm")!.props["aria-pressed"]).toBe(false);

      act(() => { findPresetButton(renderer, "Từ đầu năm")!.props.onClick(); });

      expect(findPresetButton(renderer, "Từ đầu năm")!.props["aria-pressed"]).toBe(true);
      expect(findPresetButton(renderer, "30 ngày qua")!.props["aria-pressed"]).toBe(false);
    } finally {
      jest.useRealTimers();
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
});
