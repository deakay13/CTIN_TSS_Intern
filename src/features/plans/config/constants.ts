import type { ActivityType } from "../models/IPlan";

export const PAGE_SIZE = 10;

export const PLAN_ACTIVITY_TYPES: { value: ActivityType; label: string }[] = [
  { value: "Learning", label: "Học tập" },
  { value: "Seminar", label: "Hội thảo" },
  { value: "Other", label: "Khác" },
];

export const PLAN_CAT_GROUPS = {
  CATEGORY: "Công nghệ",
  PHASE: "Giai đoạn",
  STATUS: "Kết quả dự án",
} as const;
