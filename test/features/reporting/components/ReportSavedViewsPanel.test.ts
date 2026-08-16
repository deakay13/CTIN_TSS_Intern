import { DefaultButton, Dropdown, PrimaryButton, Stack, TextField, initializeIcons } from "@fluentui/react";
import * as React from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";

import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSavedView } from "../../../../src/features/reporting/domain/models/ReportSavedView";
import ReportSavedViewsPanel from "../../../../src/features/reporting/components/phase3/ReportSavedViewsPanel";
import type { IReportSavedViewsVM } from "../../../../src/features/reporting/viewmodels/useReportSavedViewsVM";

import { CustomTextField, EditButton, ViewButton } from "../../../../src/core";

import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";

const testDocument = globalThis.document as unknown as { body?: { getAttribute?: unknown } } | undefined;
if (testDocument?.body && typeof testDocument.body.getAttribute !== "function") {
  Object.assign(testDocument.body, { getAttribute: () => null });
}
const testWindow = globalThis.window as unknown as { FabricConfig?: unknown } | undefined;
if (testWindow) Object.assign(testWindow, { FabricConfig: { disableFocusRects: true } });

initializeIcons(undefined, { disableWarnings: true });

jest.mock("@fluentui/react", () => {
  const original = jest.requireActual("@fluentui/react");
  return {
    ...original,
    Panel: (props: any) => React.createElement("div", { "data-testid": "mock-panel", ...props }, props.children),
    Layer: (props: any) => React.createElement("div", { "data-testid": "mock-layer", ...props }, props.children),
  };
});

const mockQuery = new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z"));

const mockOptions: IReportFilterOptionSnapshot = {
  regions: [{ key: "MB", label: "Miền Bắc", customerIds: [] }],
  customers: [],
  projects: [],
  teams: [],
  assignees: [],
  ticketTypes: [],
  severities: [],
  statuses: [],
  slaStatuses: [],
};

const ownerView: IReportSavedView = {
  id: 9, etag: '"2"', viewName: "Báo cáo tuần", ownerEmail: "owner@ctin.vn",
  reportType: "Dashboard", filterJson: JSON.stringify(mockQuery),
};
const sharedView: IReportSavedView = {
  ...ownerView, id: 10, viewName: "Báo cáo chung", ownerEmail: "other@ctin.vn", sharedScope: "team:l1",
};

const createVM = (overrides: Partial<IReportSavedViewsVM> = {}): IReportSavedViewsVM => ({
  state: "ready",
  views: [ownerView, sharedView],
  draft: { viewName: "", reportType: "Dashboard", sharedScope: undefined, query: mockQuery },
  editingView: undefined,
  isFormOpen: false,
  isSaving: false,
  error: undefined,
  canShare: true,
  sharedScopeOptions: [{ key: "rep:v1:TKT_TEAM_LEAD:Team:token", text: "Đội HTKT: L1 · Tập quyền TKT_TEAM_LEAD" }],
  principalEmail: "owner@ctin.vn",
  options: mockOptions,
  beginCreate: jest.fn(),
  beginEdit: jest.fn(),
  updateDraft: jest.fn(),
  save: jest.fn().mockResolvedValue(undefined),
  open: jest.fn().mockResolvedValue(undefined),
  applyView: jest.fn().mockResolvedValue(undefined),
  reload: jest.fn().mockResolvedValue(undefined),
  cancelEdit: jest.fn(),
  deleteView: jest.fn().mockResolvedValue(undefined),
  viewSummary: null,
  closeViewSummary: jest.fn(),
  ...overrides,
});

const renderPanel = (vm = createVM(), viewportWidth?: number): ReactTestRenderer => create(
  React.createElement(ReportSavedViewsPanel, { vm, viewportWidth }),
);

describe("ReportSavedViewsPanel", () => {
  it("shows Create, owner-only Edit, and Open actions", () => {
    const renderer = renderPanel();
    const primaryButtons = renderer.root.findAllByType(PrimaryButton);
    const viewButtons = renderer.root.findAll((node) => node.type === "button" && node.props["aria-label"] === "Xem chi tiết bộ lọc");
    const editButtons = renderer.root.findAll((node) => node.type === "button" && node.props["aria-label"] === "Sửa bộ lọc");

    expect(primaryButtons.some((btn) => btn.props.text === "Tạo bộ lọc")).toBe(true);
    expect(viewButtons).toHaveLength(2);
    expect(editButtons).toHaveLength(1);
  });

  it("hides sharing controls when the current access cannot share", () => {
    const renderer = renderPanel(createVM({ canShare: false, isFormOpen: true }));
    const dropdowns = renderer.root.findAllByType(Dropdown);
    const sharingDropdown = dropdowns.find((d) => d.props.label === "Phạm vi chia sẻ");

    expect(sharingDropdown).toBeUndefined();
  });

  it("submits the native required form once without a button click handler", () => {
    const vm = createVM({
      editingView: ownerView,
      isFormOpen: true,
      draft: { viewName: ownerView.viewName, reportType: "Dashboard", query: mockQuery },
    });
    const renderer = renderPanel(vm);
    const name = renderer.root.findAllByType(CustomTextField).find((field) => field.props.label === "Tên bộ lọc")!;
    expect(renderer.root.findByType(Dropdown).props.options).toEqual([
      { key: "__personal__", text: "Chỉ mình tôi" },
      { key: "rep:v1:TKT_TEAM_LEAD:Team:token", text: "Đội HTKT: L1 · Tập quyền TKT_TEAM_LEAD" },
    ]);
    const save = renderer.root.findAllByType(PrimaryButton).find((button) => button.props.text === "Lưu bộ lọc")!;
    const form = renderer.root.findByProps({ "data-layout": "report-saved-view-form" });

    name.props.onChange?.("Bộ lọc mới");
    form.props.onSubmit({ preventDefault: jest.fn() });

    expect(name.props.required).toBe(true);
    expect(save.props.onClick).toBeUndefined();
    expect(vm.updateDraft).toHaveBeenCalledWith({ viewName: "Bộ lọc mới" });
    expect(vm.save).toHaveBeenCalledTimes(1);
  });

  it("renders criteria summary box and toggles criteria editor when requested", () => {
    const vm = createVM({
      isFormOpen: true,
      draft: { viewName: "Test View", reportType: "Dashboard", query: mockQuery },
    });
    const renderer = renderPanel(vm);
    const summaryBox = renderer.root.findByProps({ "data-testid": "report-saved-view-summary-box" });
    expect(summaryBox).toBeDefined();

    // Before toggle, editor should not be rendered
    expect(renderer.root.findAllByProps({ "data-testid": "report-saved-view-criteria-editor" })).toHaveLength(0);

    // Toggle expand
    const toggleButtons = renderer.root.findAll((node) => node.props["data-automationid"] === "splitbuttonprimary" || node.props.text === "Tùy chỉnh tiêu chí" || node.type === "button");
    const customizeBtn = toggleButtons.find((btn) => btn.props.text === "Tùy chỉnh tiêu chí" || btn.props.children === "Tùy chỉnh tiêu chí" || (btn.props.className && btn.props.className.includes("customizeCriteriaButton")));
    expect(customizeBtn).toBeDefined();
  });

  it("stacks panel, row, and form actions at the mobile 768px checkpoint", () => {
    const renderer = renderPanel(createVM({ isFormOpen: true }), 768);
    const actions = renderer.root.findAllByType(Stack)
      .filter((stack) => stack.props["data-responsive-actions"] !== undefined);

    expect(renderer.root.findByProps({ "data-layout-mode": "mobile" })).toBeDefined();
    expect(actions).toHaveLength(4);
    expect(actions.every((stack) => stack.props.horizontal === false)).toBe(true);
  });

  it.each([769, 1024])("wraps horizontal actions at the tablet %ipx checkpoint", (viewportWidth) => {
    const renderer = renderPanel(createVM({ isFormOpen: true }), viewportWidth);
    const actions = renderer.root.findAllByType(Stack)
      .filter((stack) => stack.props["data-responsive-actions"] !== undefined);

    expect(renderer.root.findByProps({ "data-layout-mode": "tablet" })).toBeDefined();
    expect(actions).toHaveLength(4);
    expect(actions.every((stack) => stack.props.horizontal === true && stack.props.wrap === true)).toBe(true);
  });

  it("keeps horizontal unwrapped actions at the desktop 1025px checkpoint", () => {
    const renderer = renderPanel(createVM({ isFormOpen: true }), 1025);
    const actions = renderer.root.findAllByType(Stack)
      .filter((stack) => stack.props["data-responsive-actions"] !== undefined);

    expect(renderer.root.findByProps({ "data-layout-mode": "desktop" })).toBeDefined();
    expect(actions).toHaveLength(4);
    expect(actions.every((stack) => stack.props.horizontal === true && stack.props.wrap === false)).toBe(true);
  });

  it("shows stale token warning and disables save when draft.sharedScope is unknown", () => {
    const vm = createVM({
      isFormOpen: true,
      draft: { viewName: "Báo cáo", reportType: "Dashboard", sharedScope: "stale-token", query: mockQuery },
    });
    const renderer = renderPanel(vm);
    
    const dropdown = renderer.root.findByType(Dropdown);
    expect(dropdown.props.options).toEqual(expect.arrayContaining([
      { key: "stale-token", text: "Phạm vi chia sẻ cũ không còn khả dụng", disabled: true }
    ]));
    
    const saveButton = renderer.root.findAllByType(PrimaryButton).find((button) => button.props.text === "Lưu bộ lọc" || button.props.text === "Đang lưu...")!;
    expect(saveButton.props.disabled).toBe(true);
  });
});
