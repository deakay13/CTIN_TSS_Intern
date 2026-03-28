import type { ActivityType } from "../models/IWorklog";

export const PAGE_SIZE = 15;

export const ACTIVITY_TYPES: { value: ActivityType; label: string }[] = [
  { value: "Project", label: "Dự án" },
  { value: "Learning", label: "Học tập" },
  { value: "Seminar", label: "Hội thảo" },
  { value: "Other", label: "Khác" },
];

export const EFFORT_MIN = 0.5;
export const EFFORT_MAX = 7;
export const EFFORT_STEP = 0.5;

export const SCOPE_OPTIONS = [
  { value: "own", label: "Của tôi" },
  { value: "department", label: "Phòng" },
  { value: "center", label: "Trung tâm" },
];
