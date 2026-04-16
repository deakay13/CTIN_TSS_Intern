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
  { value: "department", label: "Phòng" },
  { value: "center", label: "Trung tâm" },
];

// ── CAT Group Keys dùng trong Worklog ────────────────────────────────────────
// Phải khớp chính xác với trường "Group" trong LST_CategoryProject (do CAT quản lý)
// Căn cứ tài liệu SRS PRJ: "Category" trong BR/Flow = "Technologies" trong Data Definition
// → categoryId của worklog = Công nghệ dự án; phaseId = Tiến độ; statusId = Kết quả
export const WORKLOG_CAT_GROUPS = {
  CATEGORY: "Công nghệ",              // Lookup tương ứng technologyIds của project
  PHASE: "Tiến độ / Trạng thái",      // Lookup tương ứng progressId của project
  STATUS: "Kết quả dự án",            // Lookup tương ứng statusId của project
} as const;
