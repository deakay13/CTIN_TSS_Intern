import type { ActivityType } from "../models/IWorklog";
import {
  EFFORT_DAY_MAX,
  EFFORT_DAY_MIN,
  EFFORT_DAY_STEP,
  EFFORT_HOUR_MAX,
  EFFORT_HOUR_MIN,
} from "@core/helper";

export const PAGE_SIZE = 10;

export const ACTIVITY_TYPES: { value: ActivityType; label: string }[] = [
  { value: "Project", label: "Dự án" },
  { value: "Learning", label: "Học tập" },
  { value: "Seminar", label: "Hội thảo" },
  { value: "Other", label: "Khác" },
];

export const EFFORT_MIN = EFFORT_HOUR_MIN;
export const EFFORT_MAX = EFFORT_HOUR_MAX;
export const EFFORT_STEP = EFFORT_DAY_STEP;
export const EFFORT_INPUT_MIN = EFFORT_DAY_MIN;
export const EFFORT_INPUT_MAX = EFFORT_DAY_MAX;
export const EFFORT_INPUT_STEP = EFFORT_DAY_STEP;

export const SCOPE_OPTIONS = [
  { value: "own", label: "Của tôi" },
  { value: "department", label: "Phòng" },
  { value: "center", label: "Trung tâm" },
];

export const WORKLOG_CAT_GROUPS = {
  CATEGORY: "Công nghệ",
  SCOPE: "Phạm vi công việc",
  PHASE: "Giai đoạn",
  STATUS: "Kết quả dự án",
} as const;

export type WorklogCategoryGroupKey = keyof typeof WORKLOG_CAT_GROUPS;

export const WORKLOG_CAT_GROUP_ALIASES: Record<WorklogCategoryGroupKey, readonly string[]> = {
  CATEGORY: ["Công nghệ"],
  SCOPE: ["Phạm vi công việc"],
  PHASE: ["Giai đoạn", "Giai đoạn / Cột mốc", "Tiến độ / Trạng thái"],
  STATUS: ["Kết quả dự án", "Trạng thái"],
};

export function isWorklogCategoryGroup(
  group: string | undefined,
  key: WorklogCategoryGroupKey,
): boolean {
  if (!group) return false;
  return WORKLOG_CAT_GROUP_ALIASES[key].includes(group);
}
