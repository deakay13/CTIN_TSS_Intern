import {
  DefaultButton,
  Dropdown,
  initializeIcons,
  MessageBar,
  PrimaryButton,
  ResponsiveMode,
  setResponsiveMode,
} from "@fluentui/react";
import * as React from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";

import ReportFilterPanel from "../../../../src/features/reporting/components/ReportFilterPanel";
import { DateField, MultiSelectDropdown } from "../../../../src/core/ui";
import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportDashboardVM } from "../../../../src/features/reporting/viewmodels/useReportDashboardVM";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";

jest.mock("../../../../src/core/ui", () => {
  const actual = jest.requireActual("../../../../src/core/ui");
  const ReactRuntime = require("react");
  return {
    ...actual,
    SidePanel: ({ isOpen, children, footer }: { isOpen: boolean; children: unknown; footer?: unknown }) => isOpen
      ? ReactRuntime.createElement("section", null, children, footer)
      : null,
  };
});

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

const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-07-31T10:00:00.000Z"),
);

const options: IReportFilterOptionSnapshot = {
  regions: [
    { key: "North", label: "Miền Bắc", customerIds: [11] },
    { key: "South", label: "Miền Nam", customerIds: [12] },
  ],
  customers: [
    { id: 11, key: "CUS-A", label: "Khách A", regionKey: "North" },
    { id: 12, key: "CUS-B", label: "Khách B", regionKey: "South" },
  ],
  projects: [
    { id: 21, key: "PRJ-A", label: "Dự án A", customerId: 11 },
    { id: 22, key: "PRJ-B", label: "Dự án B", customerId: 12 },
  ],
  teams: [
    { id: 31, key: "L1", label: "Đội L1" },
    { id: 32, key: "L2", label: "Đội L2" },
  ],
  assignees: [
    { id: 41, key: "user-a@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] },
    { id: 42, key: "user-b@ctin.vn", label: "Nguyễn Văn B", teamIds: [32] },
  ],
  ticketTypes: [{ key: "Incident", label: "Sự cố" }],
  severities: [{ id: 51, key: "Critical", label: "Nghiêm trọng" }],
  statuses: [{ key: "Closed", label: "Đã đóng" }],
  slaStatuses: [{ key: "Breached", label: "Vi phạm" }],
};

const createVM = (
  overrides: Partial<IReportDashboardVM> = {},
): IReportDashboardVM => ({
  query,
  draftQuery: query,
  appliedQuery: query,
  displayedQuery: query,
  options,
  optionErrors: {},
  isApplying: false,
  isLoadingOptions: false,
  metrics: undefined,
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

const renderPanel = (vm = createVM()): ReactTestRenderer => {
  const renderer = create(React.createElement(ReportFilterPanel, {
    isOpen: true,
    onDismiss: jest.fn(),
    vm,
  }));
  renderer.root.findByProps({ "aria-controls": "advanced-filter-grid" }).props.onClick();
  return renderer;
};

const findDropdown = (renderer: ReactTestRenderer, label: string) => renderer.root
  .findAllByType(MultiSelectDropdown)
  .find((dropdown) => dropdown.props.label === label)!;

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

describe("ReportFilterPanel", () => {
  it("renders exactly ten accessible filter groups with Fluent UI controls", () => {
    const renderer = renderPanel();
    const groups = renderer.root.findAll((node) => node.props["data-filter-group"] !== undefined);

    expect(groups.map((group) => group.props["data-filter-group"])).toEqual([
      "time",
      "customer",
      "project",
      "region",
      "team",
      "assignee",
      "ticketType",
      "severity",
      "status",
      "slaStatus",
    ]);
    expect(renderer.root.findAllByType(DateField)).toHaveLength(2);
    expect(renderer.root.findAllByType(MultiSelectDropdown)).toHaveLength(9);
    expect(renderer.root.findAllByType(MultiSelectDropdown).map((control) => control.props.label)).toEqual([
      "Khách hàng",
      "Dự án",
      "Khu vực",
      "Nhóm hỗ trợ",
      "Người hỗ trợ",
      "Loại ticket",
      "Độ nghiêm trọng",
      "Trạng thái xử lý",
      "Trạng thái SLA",
    ]);
    expect(renderer.root.findAllByType(DateField).map((control) => control.props.label)).toEqual([
      "Từ ngày",
      "Đến ngày",
    ]);
    expect(renderer.root.findByProps({ "data-layout": "report-filter-panel" }).props.role)
      .toBe("region");
  });

  it("narrows Project options by Customer and Assignee options by Team", () => {
    const renderer = renderPanel(createVM({
      draftQuery: {
        ...query,
        filter: {
          ...query.filter,
          customerCodes: ["CUS-A"],
          teamKeys: ["L2"],
        },
      },
    }));

    expect(findDropdown(renderer, "Dự án").props.options.map((option: { value: string }) => option.value))
      .toEqual(["PRJ-A"]);
    expect(findDropdown(renderer, "Người hỗ trợ").props.options
      .map((option: { value: string }) => option.value))
      .toEqual(["user-b@ctin.vn"]);
  });

  it("publishes exact UTC+7 day boundaries for both calendar controls", () => {
    const vm = createVM();
    const renderer = renderPanel(vm);
    const [fromPicker, toPicker] = renderer.root.findAllByType(DateField);

    fromPicker.props.onChange("15/06/2026");
    toPicker.props.onChange("16/07/2026");

    expect(vm.updateDraftDateRange).toHaveBeenNthCalledWith(1, {
      fromInclusive: "2026-06-14T17:00:00.000Z",
      toExclusive: "2026-07-31T10:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh",
    });
    expect(vm.updateDraftDateRange).toHaveBeenNthCalledWith(2, {
      fromInclusive: "2026-06-30T17:00:00.000Z",
      toExclusive: "2026-07-16T17:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh",
    });
  });


  it("disables Apply and announces an invalid date range next to the filters", () => {
    const renderer = renderPanel(createVM({
      draftQuery: {
        ...query,
        dateRange: {
          ...query.dateRange,
          fromInclusive: "2026-07-31T17:00:00.000Z",
          toExclusive: "2026-07-30T17:00:00.000Z",
        },
      },
    }));

    expect(renderer.root.findByType(PrimaryButton).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "data-filter-group": "time" }).props["aria-describedby"])
      .toBe("report-filter-time-error");
    expect(renderer.root.findByProps({ id: "report-filter-time-error" }).props.role).toBe("alert");
    expect(textContent(renderer)).toContain("Ngày bắt đầu phải trước ngày kết thúc");
  });

  it("announces an incomplete date separately from an out-of-order range", () => {
    const renderer = renderPanel(createVM({
      draftQuery: {
        ...query,
        dateRange: { ...query.dateRange, fromInclusive: "" },
      },
    }));

    expect(renderer.root.findByType(PrimaryButton).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "data-filter-group": "time" }).props["aria-describedby"])
      .toBe("report-filter-time-error");
    expect(textContent(renderer)).toContain("Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc hợp lệ");
    expect(textContent(renderer)).not.toContain("Ngày bắt đầu phải trước ngày kết thúc");
  });

  it("keeps Dropdown selection controlled and publishes selected-key toggles", () => {
    const vm = createVM({
      draftQuery: {
        ...query,
        filter: { ...query.filter, regionKeys: ["North"] },
      },
    });
    const renderer = renderPanel(vm);
    const region = findDropdown(renderer, "Khu vực");

    expect(region.props.value).toEqual(["North"]);
    region.props.onChange(["North", "South"]);
    region.props.onChange(["South"]);

    expect(vm.updateDraftFilter).toHaveBeenNthCalledWith(1, {
      ...query.filter,
      regionKeys: ["North", "South"],
    });
    expect(vm.updateDraftFilter).toHaveBeenNthCalledWith(2, {
      ...query.filter,
      regionKeys: ["South"],
    });
  });

  it("places a dimension-specific error on its controlled Dropdown", () => {
    const renderer = renderPanel(createVM({
      optionErrors: { projects: "REPORT_FILTER_OPTION_SOURCE_INVALID" },
    }));

    expect(findDropdown(renderer, "Dự án").props).toMatchObject({
      disabled: true,
      error: "Không thể cập nhật danh mục này.",
    });
    expect(findDropdown(renderer, "Khu vực").props).toMatchObject({
      disabled: false,
      error: undefined,
    });
  });

  it("invokes only vm.apply from the Apply action", () => {
    const vm = createVM();
    const renderer = renderPanel(vm);

    renderer.root.findByType(PrimaryButton).props.onClick();

    expect(vm.apply).toHaveBeenCalledTimes(1);
    expect(vm.updateDraftFilter).not.toHaveBeenCalled();
    expect(vm.updateDraftDateRange).not.toHaveBeenCalled();
    expect(vm.retryOptions).not.toHaveBeenCalled();
    expect(vm.reload).not.toHaveBeenCalled();
    expect(vm.rebuild).not.toHaveBeenCalled();
    expect(vm.cancel).not.toHaveBeenCalled();
  });

  it("shows safe option retry and Apply loading feedback", () => {
    const retryVM = createVM({
      options: undefined,
      optionErrors: { projects: "REPORT_FILTER_OPTION_SOURCE_INVALID" },
    });
    const retryRenderer = renderPanel(retryVM);
    const retryAction = retryRenderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Tải lại danh mục")!;

    expect(retryAction.props.text).toBe("Tải lại danh mục");
    retryAction.props.onClick();
    expect(retryVM.retryOptions).toHaveBeenCalledTimes(1);
    expect(retryRenderer.root.findByType(PrimaryButton).props.disabled).toBe(true);

    const applyingRenderer = renderPanel(createVM({ isApplying: true }));
    expect(applyingRenderer.root.findByType(PrimaryButton).props).toMatchObject({
      disabled: true,
      text: "Đang áp dụng...",
    });
  });

  it("disables and relabels option retry while preserving live status feedback", () => {
    const vm = createVM({
      options: undefined,
      optionErrors: { projects: "REPORT_FILTER_OPTION_SOURCE_INVALID" },
      isLoadingOptions: true,
    });
    const renderer = renderPanel(vm);
    const retryAction = renderer.root.findAllByType(DefaultButton)
      .find((button) => ["Tải lại danh mục", "Đang tải lại..."].indexOf(button.props.text) >= 0)!;

    expect(retryAction.props).toMatchObject({
      disabled: true,
      text: "Đang tải lại...",
    });
    expect(renderer.root.findByType(MessageBar).props.role).toBe("status");
    retryAction.props.onClick();
    expect(vm.retryOptions).not.toHaveBeenCalled();
  });

  it("does not expose later-phase report controls or placeholders", () => {
    const renderer = renderPanel();
    const content = textContent(renderer);

    ["SLA Risk", "Workload", "Báo cáo khách hàng", "Báo cáo dự án", "Saved Views"]
      .forEach((laterPhaseText) => expect(content).not.toContain(laterPhaseText));
  });
});
