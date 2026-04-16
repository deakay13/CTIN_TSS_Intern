import { SRMRole } from "@core/repositories/DepartmentRepository";
import {
  IHomeEffortBreakdown,
  IHomeManagerSummary,
  IHomeRoleMeta,
  IHomeCategoryBreakdown,
} from "../models/IHomeDashboard";

export const EFFORT_LIMIT = 40.0; // Mốc cảnh báo 40 giờ (tương đương 5 ngày) / người / tuần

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
  totalHeadcount: 0,
};

export const EMPTY_CATEGORY_BREAKDOWN: IHomeCategoryBreakdown = {
  technology: { metrics: [], series: [] },
  phase: [],
  status: [],
};

export const HOME_ROLE_META: Record<SRMRole, IHomeRoleMeta> = {
  [SRMRole.Employee]: {
    homeVariant: "employee",
    projectCardTitle: "Dự án đang tham gia",
    managerCardTitle: "Tổng quan đơn vị tuần này",
  },
  [SRMRole.UnitManager]: {
    homeVariant: "unitManager",
    projectCardTitle: "Dự án trong phòng",
    managerCardTitle: "Tổng quan phòng tuần này",
  },
  [SRMRole.Manager]: {
    homeVariant: "manager",
    projectCardTitle: "Dự án toàn trung tâm",
    managerCardTitle: "Tổng quan trung tâm tuần này",
  },
};
