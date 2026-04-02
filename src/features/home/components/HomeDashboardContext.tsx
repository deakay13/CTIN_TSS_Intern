import * as React from "react";
import type { IProject } from "@features/projects/models/IProject";
import type { IWeeklyReport } from "@features/reports/models/IWorklog";
import type {
  HomeVariant,
  IHomeEffortBreakdown,
  IHomeManagerSummary,
} from "../models/IHomeDashboard";
import type { SRMRole } from "@core/repositories/DepartmentRepository";
import {
  EMPTY_EFFORT_BREAKDOWN,
  EMPTY_MANAGER_SUMMARY,
  EFFORT_LIMIT,
} from "../constants/homeDashboard.constants";

export interface IHomeDashboardContext {
  loading: boolean;
  error: string | null;
  effortError: string | null;
  projectsError: string | null;
  managerError: string | null;
  role: SRMRole;
  homeVariant: HomeVariant;
  projectCardTitle: string;
  managerCardTitle: string;
  personalEffort: number;
  effortBreakdown: IHomeEffortBreakdown;
  trackedProjects: IProject[];
  managerSummary: IHomeManagerSummary;
  weeklyReports: IWeeklyReport[];
  weeklyReportsError: string | null;
  weeklyReportsScopeLabel: string;
  effortLimit: number;
  selectedProjectId: number | null;
  setSelectedProjectId: (id: number | null) => void;
  reload: () => void;
}

const defaultContext: IHomeDashboardContext = {
  loading: true,
  error: null,
  effortError: null,
  projectsError: null,
  managerError: null,
  role: 0 as unknown as SRMRole,
  homeVariant: "employee",
  projectCardTitle: "Dự án",
  managerCardTitle: "Đội nhóm",
  personalEffort: 0,
  effortBreakdown: EMPTY_EFFORT_BREAKDOWN,
  trackedProjects: [],
  managerSummary: EMPTY_MANAGER_SUMMARY,
  weeklyReports: [],
  weeklyReportsError: null,
  weeklyReportsScopeLabel: "",
  effortLimit: EFFORT_LIMIT,
  selectedProjectId: null,
  setSelectedProjectId: () => {},
  reload: () => {},
};

const HomeDashboardContext = React.createContext<IHomeDashboardContext>(defaultContext);

export const useHomeDashboard = () => React.useContext(HomeDashboardContext);

export interface IHomeDashboardProviderProps {
  value: IHomeDashboardContext;
  children: React.ReactNode;
}

export const HomeDashboardProvider: React.FC<IHomeDashboardProviderProps> = ({
  value,
  children,
}) => {
  return (
    <HomeDashboardContext.Provider value={value}>
      {children}
    </HomeDashboardContext.Provider>
  );
};
