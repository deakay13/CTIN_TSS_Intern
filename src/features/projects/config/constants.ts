export const PROJECT_GROUPS = {
  MILESTONE: "Giai đoạn",
  STATUS: "Kết quả dự án",
  TECHNOLOGY: "Công nghệ",
} as const;

export type ProjectGroupKey = keyof typeof PROJECT_GROUPS;

export const PROJECT_GROUP_ALIASES: Record<ProjectGroupKey, readonly string[]> = {
  MILESTONE: ["Giai đoạn", "Giai đoạn / Cột mốc"],
  STATUS: ["Kết quả dự án", "Trạng thái"],
  TECHNOLOGY: ["Công nghệ"],
};

export function isProjectGroup(group: string | undefined, key: ProjectGroupKey): boolean {
  if (!group) return false;
  return PROJECT_GROUP_ALIASES[key].includes(group);
}

export const BU_CODES = ["BU1", "BU2", "BU3", "BU4", "BU5"] as const;
