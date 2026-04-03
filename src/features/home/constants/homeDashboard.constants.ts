import { SRMRole } from "@core/repositories/DepartmentRepository";
import {
  IHomeEffortBreakdown,
  IHomeManagerSummary,
  IHomeRoleMeta,
  IHomeCategoryBreakdown,
} from "../models/IHomeDashboard";

export const EFFORT_LIMIT = 5.0; // Mốc cảnh báo 5.0 ngày

export const EMPTY_EFFORT_BREAKDOWN: IHomeEffortBreakdown = {
  Project: 0,
  Learning: 0,
  Seminar: 0,
  Other: 0,
  Total: 0,
};

export const EMPTY_MANAGER_SUMMARY: IHomeManagerSummary = {
  headcount: 0,
  totalEffort: 0,
};

export const EMPTY_CATEGORY_BREAKDOWN: IHomeCategoryBreakdown = {
  technology: [],
  phase: [],
  status: [],
};

export const HOME_ROLE_META: Record<SRMRole, IHomeRoleMeta> = {
  [SRMRole.Employee]: {
    homeVariant: "employee",
    projectCardTitle: "Dự án đang tham gia",
    managerCardTitle: "Tổng quan đơn vị (Tuần này)",
  },
  [SRMRole.UnitManager]: {
    homeVariant: "unitManager",
    projectCardTitle: "Dự án trong phòng",
    managerCardTitle: "Tổng quan phòng (Tuần này)",
  },
  [SRMRole.Manager]: {
    homeVariant: "manager",
    projectCardTitle: "Dự án toàn trung tâm",
    managerCardTitle: "Tổng quan trung tâm (Tuần này)",
  },
};
