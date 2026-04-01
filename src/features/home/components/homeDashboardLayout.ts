import { EffortBreakdownWidget } from "./EffortBreakdownWidget";
import { ManagerSummaryWidget } from "./ManagerSummaryWidget";
import { PersonalEffortWidget } from "./PersonalEffortWidget";
import { ProjectListWidget } from "./ProjectListWidget";
import type {
  HomeWidgetId,
  HomeLayoutVariant,
  IHomeLayoutItem,
  IHomeWidgetDefinition,
} from "./homeDashboard.types";

export const HOME_WIDGET_REGISTRY: IHomeWidgetDefinition[] = [
  {
    id: "personal-effort",
    label: "Effort tuần này",
    supportedSizes: ["1-cell"],
    defaultSize: "1-cell",
    component: PersonalEffortWidget,
  },
  {
    id: "effort-breakdown",
    label: "Phân bổ effort",
    supportedSizes: ["1-cell"],
    defaultSize: "1-cell",
    component: EffortBreakdownWidget,
  },
  {
    id: "project-list",
    label: "Danh sách dự án",
    supportedSizes: ["2-cell-horizontal"],
    defaultSize: "2-cell-horizontal",
    component: ProjectListWidget,
  },
  {
    id: "manager-summary",
    label: "Tổng quan quản lý",
    supportedSizes: ["2-cell-horizontal"],
    defaultSize: "2-cell-horizontal",
    component: ManagerSummaryWidget,
  },
];

const HOME_LAYOUTS: Record<HomeLayoutVariant, IHomeLayoutItem[]> = {
  loading: [
    { id: "manager-summary", size: "2-cell-horizontal" },
    { id: "project-list", size: "2-cell-horizontal" },
    { id: "personal-effort", size: "1-cell" },
    { id: "effort-breakdown", size: "1-cell" },
  ],
  employee: [
    { id: "personal-effort", size: "1-cell" },
    { id: "effort-breakdown", size: "1-cell" },
    { id: "project-list", size: "2-cell-horizontal" },
  ],
  unitManager: [
    { id: "manager-summary", size: "2-cell-horizontal" },
    { id: "personal-effort", size: "1-cell" },
    { id: "effort-breakdown", size: "1-cell" },
    { id: "project-list", size: "2-cell-horizontal" },
  ],
  manager: [
    { id: "manager-summary", size: "2-cell-horizontal" },
    { id: "project-list", size: "2-cell-horizontal" },
    { id: "personal-effort", size: "1-cell" },
    { id: "effort-breakdown", size: "1-cell" },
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
