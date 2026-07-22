import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IProject } from "@features/projects";
import type { IWeeklyReport } from "@features/reports";
import type {
  HomeVariant,
  IHomeEffortBreakdown,
  IHomeManagerSummary,
  IHomeCategoryBreakdown,
  IHomeWeekRange,
  IHomeMonthlyReport,
} from "../models/IHomeDashboard";
import type { TSSRole } from "@core/repositories/DepartmentRepository";
import {
  EMPTY_EFFORT_BREAKDOWN,
  EMPTY_MANAGER_SUMMARY,
  EFFORT_LIMIT,
  EMPTY_CATEGORY_BREAKDOWN,
  EMPTY_MONTHLY_REPORT,
} from "../constants/homeDashboard.constants";

export interface IHomeDashboardContext {
  spContext?: WebPartContext;
  loading: boolean;
  error: string | null;
  effortError: string | null;
  projectsError: string | null;
  managerError: string | null;
  categoryBreakdownError: string | null;
  role: TSSRole;
  homeVariant: HomeVariant;
  projectCardTitle: string;
  managerCardTitle: string;
  personalEffort: number;
  effortBreakdown: IHomeEffortBreakdown;
  categoryBreakdown: IHomeCategoryBreakdown;
  trackedProjects: IProject[];
  managerSummary: IHomeManagerSummary;
  monthlyReport: IHomeMonthlyReport;
  weeklyReports: IWeeklyReport[];
  weeklyReportsError: string | null;
  weeklyReportsScopeLabel: string;
  effortLimit: number;
  selectedProjectId: number | null;
  selectedPeriod: IHomeWeekRange | null;
  selectedPeriodLabel: string;
  setSelectedPeriod: (period: IHomeWeekRange) => void;
  setSelectedProjectId: (id: number | null) => void;
  comparisonPeriod: IHomeWeekRange | null;
  setComparisonPeriod: (period: IHomeWeekRange | null) => void;
  comparisonLoading: boolean;
  departments: { code: string; title: string; memberEmails: string[] }[];
  allEmployeeNames?: Record<string, string>;
  departmentCode?: string;
  missingReporters: { departmentName: string; employees: { email: string; name: string }[] }[];
  operationalNarratives: {
    risks: { worklogId: number; employeeName: string; text: string; projectTitle?: string }[];
    nextPlans: { worklogId: number; employeeName: string; text: string; projectTitle?: string }[];
    recommendations: { worklogId: number; employeeName: string; text: string; projectTitle?: string }[];
  };
  unreportedWeek: { week: number; year: number } | null;
  setUnreportedWeek: (week: { week: number; year: number }) => void;
  reload: () => void;
}

const defaultContext: IHomeDashboardContext = {
  spContext: undefined,
  loading: true,
  error: null,
  effortError: null,
  projectsError: null,
  managerError: null,
  categoryBreakdownError: null,
  role: 0 as unknown as TSSRole,
  homeVariant: "employee",
  projectCardTitle: "Dự án",
  managerCardTitle: "Đội nhóm",
  personalEffort: 0,
  effortBreakdown: EMPTY_EFFORT_BREAKDOWN,
  categoryBreakdown: EMPTY_CATEGORY_BREAKDOWN,
  trackedProjects: [],
  managerSummary: EMPTY_MANAGER_SUMMARY,
  monthlyReport: EMPTY_MONTHLY_REPORT,
  weeklyReports: [],
  weeklyReportsError: null,
  weeklyReportsScopeLabel: "",
  effortLimit: EFFORT_LIMIT,
  selectedProjectId: null,
  selectedPeriod: null,
  selectedPeriodLabel: "",
  setSelectedPeriod: () => {},
  setSelectedProjectId: () => {},
  comparisonPeriod: null,
  setComparisonPeriod: () => {},
  comparisonLoading: false,
  departments: [],
  allEmployeeNames: {},
  departmentCode: undefined,
  missingReporters: [],
  operationalNarratives: { risks: [], nextPlans: [], recommendations: [] },
  unreportedWeek: null,
  setUnreportedWeek: () => {},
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
