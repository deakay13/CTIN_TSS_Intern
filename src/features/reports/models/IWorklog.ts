// ── Activity Types ────────────────────────────────────────────────────────────
// Re-export từ @features/plans để dùng chung, tránh duplicate
export type { ActivityType } from "@features/plans";
export { ACTIVITY_TYPE_LABELS } from "@features/plans";

// IPlan re-export để tránh breaking change với useWorklogListVM
export type { IPlan } from "@features/plans";

// ── Worklog ───────────────────────────────────────────────────────────────────

import type { ActivityType } from "@features/plans";

export interface IWorklog {
  id: number;
  employeeId?: number;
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
  categoryIds?: number[];
  categoryTitle?: string;
  phaseId?: number;
  phaseTitle?: string;
  currentProgress?: string;
  statusId?: number;
  statusTitle?: string;
  scopeId?: number;
  scopeIds?: number[];
  scopeTitles?: string[];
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
  Employee?: { Id: number; Title?: string; EMail?: string; Email?: string };
  Week: number;
  Year: number;
  ActivityType: string;
  Project?: { Id: number; ProjectName?: string };
  Plan?: { Id: number; Title?: string };
  Category?: { Id: number; Title?: string };
  Progress?: { Id: number; Title?: string };
  CurrentProgress?: string;
  Status?: { Id: number; Title?: string };
  Effort: number;
  WorklogScope?:
    | { results?: { Id: number; Title?: string }[] }
    | { Id: number; Title?: string };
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
  categoryIds?: number[];
  phaseId?: number;
  currentProgress?: string;
  statusId?: number;
  endDate?: string;
  effort: number;
  scopeId?: number;
  scopeIds?: number[];
  description: string;
  nextPlan?: string;
  risk?: string;
  recommendation?: string;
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
  Employee?: { Id: number; Title?: string; EMail?: string; Email?: string };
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
