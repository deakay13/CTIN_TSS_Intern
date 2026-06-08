export interface IHomeEffortBreakdown {
  Project: number;
  Learning: number;
  Seminar: number;
  Other: number;
  Total: number;
}


export interface IHomeManagerSummary {
  headcount: number;
  totalEffort: number;
  totalHeadcount: number;
}

export interface IHomeWeekRange {
  year: number;
  periodType?: "month" | "range" | "quarter" | "year" | "week";
  month?: number;
  quarter?: 1 | 2 | 3 | 4;
  startMonth?: number;
  endMonth?: number;
  startWeek: number;
  endWeek: number;
  weeks: number[];
}

export type HomeVariant = "employee" | "unitManager" | "manager";

export interface IHomeRoleMeta {
  homeVariant: HomeVariant;
  projectCardTitle: string;
  managerCardTitle: string;
}

export interface IHomeCategoryBreakdownItem {
  id: string | number;
  title: string;
  effort: number;
  worklogCount: number;
}

export type HomeBreakdownActivityType = "Project" | "Learning" | "Seminar" | "Other";

export interface IHomeCategoryBreakdownGroup {
  key: HomeBreakdownActivityType;
  label: string;
  totalCount: number;
  items: IHomeCategoryBreakdownItem[];
}

export interface IHomeTechnologyRadarData {
  metrics: string[];
  series: {
    name: string;
    data: number[];
  }[];
}

export interface IHomeCategoryBreakdown {
  technology: IHomeTechnologyRadarData;
  phase: IHomeCategoryBreakdownGroup[];
  status: IHomeCategoryBreakdownGroup[];
}

export interface IHomeNarrativeItem {
  id: string;
  worklogId: number;
  title: string;
  content: string;
  employeeName: string;
  employeeEmail: string;
  week: number;
  year: number;
  weekLabel: string;
}

export type MonthlyWorkPackageKey = "KS" | "GP" | "BC" | "HT" | "TS" | "DT" | "HS" | "TK";

export interface IHomeMonthlyPeriod {
  year: number;
  startWeek: number;
  endWeek: number;
}

export interface IHomeMonthlyAppendix01Row {
  index: number;
  projectId: number;
  projectCode: string;
  projectTitle: string;
  description: string;
  milestoneTitle: string;
  currentProgress: string;
  statusTitle: string;
  customer: string;
  businessUnitCode: string;
  am: string;
  nextPlan: string;
  risk: string;
  recommendation: string;
}

export interface IHomeMonthlyAppendix02Row {
  index: number;
  projectId?: number;
  projectCode: string;
  projectTitle: string;
  description: string;
  employeeEmail: string;
  employeeName: string;
  role: "Chủ trì" | "Hỗ trợ" | "Không xác định";
  customer: string;
  businessUnitCode: string;
  am: string;
  scopes: Record<MonthlyWorkPackageKey, number>;
  efforts: Record<MonthlyWorkPackageKey, number>;
  totalEffort: number;
  worklogCount: number;
}

export interface IHomeMonthlyStatusRow {
  label: string;
  byStatus: Record<string, number>;
  total: number;
}

export interface IHomeMonthlyDistributionRow {
  label: string;
  byMilestone: Record<string, number>;
  total: number;
  sharePercent: number;
}

export interface IHomeMonthlyWorkPackageRow {
  key: MonthlyWorkPackageKey;
  label: string;
  peopleProjectCount: number;
  worklogCount: number;
  effort: number;
}

export interface IHomeMonthlyReport {
  periodLabel: string;
  prevPeriodLabel?: string;
  scopeLabel: string;
  totalProjects: number;
  projectsWithWorklogs: number;
  participantCount: number;
  totalWorklogs: number;
  totalEffort: number;
  milestoneLabels: string[];
  statusLabels: string[];
  appendix01Rows: IHomeMonthlyAppendix01Row[];
  appendix02Rows: IHomeMonthlyAppendix02Row[];
  prevAppendix02Rows?: IHomeMonthlyAppendix02Row[];
  statusMatrix: IHomeMonthlyStatusRow[];
  statusTotals: Record<string, number> & { total: number };
  buDistribution: IHomeMonthlyDistributionRow[];
  workPackageMatrix: IHomeMonthlyWorkPackageRow[];
  riskItems: IHomeNarrativeItem[];
  nextPlanItems: IHomeNarrativeItem[];
  recommendationItems: IHomeNarrativeItem[];
}
