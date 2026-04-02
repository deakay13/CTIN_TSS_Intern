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
