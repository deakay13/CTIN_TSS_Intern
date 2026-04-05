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
