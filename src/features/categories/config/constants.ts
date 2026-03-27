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
  { key: "Công nghệ", label: "Công nghệ", icon: "Devices2" },
  { key: "Phạm vi công việc", label: "Phạm vi công việc", icon: "WorkFlow" },
  { key: "Tiến độ / Trạng thái", label: "Tiến độ / Trạng thái", icon: "Clock" },
  { key: "Kết quả dự án", label: "Kết quả dự án", icon: "Trophy2" },
  { key: "Giai đoạn / Cột mốc", label: "Giai đoạn / Cột mốc", icon: "Flag" },
];

export const DEFAULT_GROUP = CATEGORY_GROUPS[0].key;

// ── Phân quyền ────────────────────────────────────────────────────────────────
export enum CategoryRole {
  Manager = "Manager",
  UnitManager = "UnitManager",
}
