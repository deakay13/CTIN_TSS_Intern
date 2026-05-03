// ── Dept code của Trung tâm tư vấn giải pháp ────────────────────────────────
export const CATEGORY_MANAGER_DEPT_CODE = "TVGP";

// ── SharePoint List ───────────────────────────────────────────────────────────
export const CATEGORY_LIST_TITLE = "LST_CategoryProject";

// ── Nhóm danh mục (hardcode) ─────────────────────────────────────────────────
export interface ICategoryGroup {
  key: string;
  label: string;
  icon: string;
}

export const CATEGORY_GROUPS: ICategoryGroup[] = [
  { key: "Giai đoạn", label: "Giai đoạn", icon: "Flag" },
  { key: "Kết quả dự án", label: "Kết quả dự án", icon: "Trophy2" },
  { key: "Công nghệ", label: "Công nghệ", icon: "Devices2" },
  { key: "Phạm vi công việc", label: "Phạm vi công việc", icon: "WorkFlow" },
];

export const CATEGORY_GROUP_ALIASES: Record<string, readonly string[]> = {
  "Giai đoạn": ["Giai đoạn", "Giai đoạn / Cột mốc", "Tiến độ / Trạng thái"],
  "Kết quả dự án": ["Kết quả dự án", "Trạng thái"],
  "Công nghệ": ["Công nghệ"],
  "Phạm vi công việc": ["Phạm vi công việc"],
};

export function isCategoryGroup(group: string | undefined, selectedGroup: string): boolean {
  if (!group) return false;
  return (CATEGORY_GROUP_ALIASES[selectedGroup] || [selectedGroup]).includes(group);
}

export const DEFAULT_GROUP = CATEGORY_GROUPS[0].key;

// ── Phân quyền ────────────────────────────────────────────────────────────────
export enum CategoryRole {
  Manager = "Manager",
  UnitManager = "UnitManager",
}
