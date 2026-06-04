import {
  EffortBreakdownWidget,
  ManagerSummaryWidget,
  PersonalEffortWidget,
  ProjectListWidget,
  ProjectHistoryWidget,
  WeeklyWorklogTabsWidget,
  CategoryBreakdownTabsWidget,
  WeekRangeSelectorWidget,
  ManagerReportWidget,
} from "../../widgets";
import type {
  HomeWidgetId,
  HomeLayoutVariant,
  IHomeLayoutItem,
  IHomeWidgetDefinition,
} from "../../../models/IHomeWidget";

export const HOME_WIDGET_REGISTRY: IHomeWidgetDefinition[] = [
  {
    id: "week-range-selector",
    label: "Khoảng thời gian",
    supportedSizes: ["2-cell-horizontal", "3-cell", "4-cell"],
    defaultSize: "3-cell",
    component: WeekRangeSelectorWidget,
  },
  {
    id: "personal-effort",
    label: "Effort tuần này",
    supportedSizes: ["2-cell-horizontal"],
    defaultSize: "2-cell-horizontal",
    component: PersonalEffortWidget,
  },
  {
    id: "effort-breakdown",
    label: "Phân bổ effort",
    supportedSizes: ["2-cell-horizontal"],
    defaultSize: "2-cell-horizontal",
    component: EffortBreakdownWidget,
  },
  {
    id: "project-list",
    label: "Danh sách dự án",
    supportedSizes: ["2-cell-horizontal", "4-cell"],
    defaultSize: "2-cell-horizontal",
    component: ProjectListWidget,
  },
  {
    id: "project-history",
    label: "Lịch sử dự án",
    supportedSizes: ["2-cell-horizontal", "4-cell"],
    defaultSize: "2-cell-horizontal",
    component: ProjectHistoryWidget,
  },
  {
    id: "manager-summary",
    label: "Tổng quan quản lý",
    supportedSizes: ["4-cell"],
    defaultSize: "4-cell",
    component: ManagerSummaryWidget,
  },
  {
    id: "manager-report",
    label: "Báo cáo quản lý",
    supportedSizes: ["4-cell"],
    defaultSize: "4-cell",
    component: ManagerReportWidget,
  },
  {
    id: "weekly-worklog-tabs",
    label: "Thống kê tuần",
    supportedSizes: ["4-cell"],
    defaultSize: "4-cell",
    component: WeeklyWorklogTabsWidget,
  },
  {
    id: "category-breakdown-tabs",
    label: "Phân bổ danh mục",
    supportedSizes: ["4-cell"],
    defaultSize: "4-cell",
    component: CategoryBreakdownTabsWidget,
  },
];

const HOME_LAYOUTS: Record<HomeLayoutVariant, IHomeLayoutItem[]> = {
  loading: [
    { id: "week-range-selector", size: "3-cell" },
    { id: "manager-summary", size: "4-cell" },
    { id: "manager-report", size: "4-cell" },
    { id: "personal-effort", size: "2-cell-horizontal" },
    { id: "effort-breakdown", size: "2-cell-horizontal" },
    { id: "project-list", size: "2-cell-horizontal" },
    { id: "project-history", size: "2-cell-horizontal" },
    { id: "weekly-worklog-tabs", size: "4-cell" },
    { id: "category-breakdown-tabs", size: "4-cell" },
  ],
  employee: [
    { id: "personal-effort", size: "2-cell-horizontal" },
    { id: "effort-breakdown", size: "2-cell-horizontal" },
    { id: "project-list", size: "2-cell-horizontal" },
    { id: "project-history", size: "2-cell-horizontal" },
  ],
  unitManager: [
    // ── Tầng 0: Điều khiển ──
    { id: "week-range-selector", size: "3-cell" },

    // ── Tầng 1: Nhân sự & Effort (LST_Reports) ──
    { id: "manager-summary", size: "4-cell" },
    { id: "weekly-worklog-tabs", size: "4-cell" },

    // ── Tầng 2: Dự án & Phân loại (LST_Projects + LST_CategoryProject) ──
    { id: "manager-report", size: "4-cell" },
    { id: "category-breakdown-tabs", size: "4-cell" },

    // ── Tầng 3: Cá nhân ──
    { id: "personal-effort", size: "2-cell-horizontal" },
    { id: "effort-breakdown", size: "2-cell-horizontal" },
    { id: "project-list", size: "2-cell-horizontal" },
    { id: "project-history", size: "2-cell-horizontal" },
  ],
  manager: [
    // ── Tầng 0: Điều khiển ──
    { id: "week-range-selector", size: "3-cell" },

    // ── Tầng 1: Nhân sự & Effort (LST_Reports) ──
    { id: "manager-summary", size: "4-cell" },
    { id: "weekly-worklog-tabs", size: "4-cell" },

    // ── Tầng 2: Dự án & Phân loại (LST_Projects + LST_CategoryProject) ──
    { id: "manager-report", size: "4-cell" },
    { id: "category-breakdown-tabs", size: "4-cell" },

    // ── Tầng 3: Cá nhân ──
    { id: "personal-effort", size: "2-cell-horizontal" },
    { id: "effort-breakdown", size: "2-cell-horizontal" },
    { id: "project-list", size: "2-cell-horizontal" },
    { id: "project-history", size: "2-cell-horizontal" },
  ],
};

export function getHomeDashboardLayout(variant: HomeLayoutVariant): IHomeLayoutItem[] {
  return HOME_LAYOUTS[variant] || HOME_LAYOUTS.employee;
}

export function getHomeWidgetDefinition(
  id: HomeWidgetId,
): IHomeWidgetDefinition | undefined {
  return HOME_WIDGET_REGISTRY.find((widget) => widget.id === id);
}
