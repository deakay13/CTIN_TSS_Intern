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

export interface IHomeCategoryBreakdown {
  technology: IHomeCategoryBreakdownItem[];
  phase: IHomeCategoryBreakdownItem[];
  status: IHomeCategoryBreakdownItem[];
}
