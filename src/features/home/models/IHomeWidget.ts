import type * as React from "react";
import type { IProject } from "@features/projects";
import type {
  HomeVariant,
  IHomeEffortBreakdown,
  IHomeManagerSummary,
} from "./IHomeDashboard";

export type HomeWidgetId =
  | "personal-effort"
  | "effort-breakdown"
  | "project-list"
  | "project-history"
  | "manager-summary"
  | "manager-report"
  | "weekly-worklog-tabs"
  | "category-breakdown-tabs"
  | "week-range-selector"
  | "operational-alerts"
  | "manager-missing-reporters";


export type HomeWidgetSize = "1-cell" | "2-cell-horizontal" | "3-cell" | "4-cell";

export type HomeLayoutVariant = HomeVariant | "loading";

export interface IHomeWidgetProps {
  size: HomeWidgetSize;
}

export interface IHomeWidgetDefinition {
  id: HomeWidgetId;
  label: string;
  supportedSizes: HomeWidgetSize[];
  defaultSize: HomeWidgetSize;
  component: React.ComponentType<IHomeWidgetProps>;
}

export interface IHomeLayoutItem {
  id: HomeWidgetId;
  size: HomeWidgetSize;
}
