import type * as React from "react";
import type { IProject } from "@features/projects/models/IProject";
import type {
  HomeVariant,
  IHomeEffortBreakdown,
  IHomeManagerSummary,
} from "../viewmodels/useHomePageVM";

export type HomeWidgetId =
  | "personal-effort"
  | "effort-breakdown"
  | "project-list"
  | "manager-summary";

export type HomeWidgetSize = "1-cell" | "2-cell-horizontal";

export type HomeLayoutVariant = HomeVariant | "loading";

export interface IHomeDashboardSharedProps {
  loading: boolean;
  effortError: string | null;
  projectsError: string | null;
  managerError: string | null;
  personalEffort: number;
  effortBreakdown: IHomeEffortBreakdown;
  trackedProjects: IProject[];
  managerSummary: IHomeManagerSummary;
  effortLimit: number;
  projectCardTitle: string;
  managerCardTitle: string;
  onOpenProjects: () => void;
  onOpenReports: () => void;
  onOpenWeeklyReports: () => void;
}

export interface IHomeWidgetProps extends IHomeDashboardSharedProps {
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
