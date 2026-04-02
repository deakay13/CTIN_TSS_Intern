// ── Activity Types ────────────────────────────────────────────────────────────
export type ActivityType = "" | "Project" | "Learning" | "Seminar" | "Other";

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  "": "",
  Project: "Dự án",
  Learning: "Học tập",
  Seminar: "Hội thảo",
  Other: "Khác",
};

// ── Worklog ───────────────────────────────────────────────────────────────────

export interface IWorklog {
  id: number;
  employeeEmail: string;
  employeeName: string;
  week: number;
  year: number;
  weekLabel: string;
  activityType: ActivityType;
  projectId?: number;
  projectTitle?: string;
  planId?: number;
  planTitle?: string;
  categoryId?: number;
  categoryTitle?: string;
  phaseId?: number;
  phaseTitle?: string;
  statusId?: number;
  statusTitle?: string;
  effort: number;
  scope: string;
  description: string;
  nextPlan?: string;
  risk?: string;
  recommendation?: string;
  createdAt: string;
  modifiedAt: string;
}

export interface IWorklogSPItem {
  Id: number;
  Employee?: { Id: number; Title?: string; EMail?: string };
  Week: number;
  Year: number;
  ActivityType: string;
  Project?: { Id: number; ProjectName?: string };
  Plan?: { Id: number; Title?: string };
  Category?: { Id: number; Title?: string };
  Progress?: { Id: number; Title?: string };
  Status?: { Id: number; Title?: string };
  Effort: number;
  Scope?: string;
  Description?: string;
  NextPlan?: string;
  Risk?: string;
  Recommendation?: string;
  Created: string;
  Modified: string;
}

export interface IWorklogInput {
  week: number;
  year: number;
  activityType: ActivityType;
  projectId?: number;
  planId?: number;
  categoryId?: number;
  phaseId?: number;
  statusId?: number;
  endDate?: string;
  effort: number;
  scope?: string;
  description: string;
  nextPlan?: string;
  risk?: string;
  recommendation?: string;
}

// ── Plan ──────────────────────────────────────────────────────────────────────

export interface IPlan {
  id: number;
  title: string;
  content: string;
  activityType: ActivityType;
  categoryId?: number;
  categoryTitle?: string;
  phaseId?: number;
  phaseTitle?: string;
  statusId?: number;
  statusTitle?: string;
  endDate?: string;
  createdByEmail: string;
  createdAt: string;
  modifiedAt: string;
}

export interface IPlanSPItem {
  Id: number;
  Title: string;
  Content?: string;
  ActivityType: string;
  Category?: { Id: number; Title?: string };
  Progress?: { Id: number; Title?: string };
  Status?: { Id: number; Title?: string };
  EndDate?: string;
  Author?: { EMail?: string };
  Created: string;
  Modified: string;
}

export interface IPlanInput {
  title: string;
  content?: string;
  activityType: ActivityType;
  categoryId?: number;
  phaseId?: number;
  statusId?: number;
  endDate?: string;
}

// ── Weekly Report ─────────────────────────────────────────────────────────────

export interface IWeeklyReport {
  id: number;
  week: number;
  year: number;
  employeeEmail: string;
  employeeName: string;
  department?: string;
  projectCount: number;
  learningCount: number;
  seminarCount: number;
  otherCount: number;
  totalWorklog: number;
  projectEffort: number;
  learningEffort: number;
  seminarEffort: number;
  otherEffort: number;
  totalEffort: number;
  updatedAt: string;
}

export interface IWeeklyReportSPItem {
  Id: number;
  Title?: string;
  Employee?: { Id: number; Title?: string; EMail?: string };
  Week: number;
  Year: number;
  Department?: string;
  ProjectCount?: number;
  LearnigCount?: number;
  SeminarCount?: number;
  OtherCount?: number;
  TotalWorklog?: number;
  TotalEffort?: number;
  Modified: string;
}
