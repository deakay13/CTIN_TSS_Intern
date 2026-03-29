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

// ── CAT Group Keys dùng trong Worklog ────────────────────────────────────────
// Phải khớp chính xác với trường "Group" trong LST_CategoryProject (do CAT quản lý)
// Căn cứ tài liệu SRS PRJ: "Category" trong BR/Flow = "Technologies" trong Data Definition
// → categoryId của worklog = Công nghệ dự án; phaseId = Tiến độ; statusId = Kết quả
export const WORKLOG_CAT_GROUPS = {
  CATEGORY: "Công nghệ",              // Lookup tương ứng technologyIds của project
  PHASE: "Tiến độ / Trạng thái",      // Lookup tương ứng progressId của project
  STATUS: "Kết quả dự án",            // Lookup tương ứng statusId của project
} as const;
