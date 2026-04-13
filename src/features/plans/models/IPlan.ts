export type ActivityType = "" | "Project" | "Learning" | "Seminar" | "Other";

export interface IPlanHistoryEvent {
  action: string;
  timestamp: string;
  actorName: string;
  actorEmail: string;
  details?: string;
}


export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  "": "",
  Project: "Dự án",
  Learning: "Học tập",
  Seminar: "Hội thảo",
  Other: "Khác",
};

export const PLAN_ACTIVITY_TYPES: { value: ActivityType; label: string }[] = [
  { value: "Learning", label: "Học tập" },
  { value: "Seminar", label: "Hội thảo" },
  { value: "Other", label: "Khác" },
];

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
  createdByName?: string;
  histories: IPlanHistoryEvent[];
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
  Author?: { Id?: number; Title?: string; EMail?: string };
  Histories?: string;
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
