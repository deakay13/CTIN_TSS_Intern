import { SRMRole } from "@core/repositories/DepartmentRepository";
import {
  IHomeEffortBreakdown,
  IHomeManagerSummary,
  IHomeRoleMeta,
  IHomeCategoryBreakdown,
  IHomeMonthlyReport,
} from "../models/IHomeDashboard";

export const EFFORT_LIMIT = 5.0; // Mốc cảnh báo 5 ngày / người / tuần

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

export const EMPTY_MONTHLY_REPORT: IHomeMonthlyReport = {
  periodLabel: "",
  scopeLabel: "",
  totalProjects: 0,
  projectsWithWorklogs: 0,
  participantCount: 0,
  totalWorklogs: 0,
  totalEffort: 0,
  milestoneLabels: [],
  statusLabels: [],
  appendix01Rows: [],
  appendix02Rows: [],
  statusMatrix: [],
  statusTotals: { total: 0 },
  buDistribution: [],
  workPackageMatrix: [],
  riskItems: [],
  nextPlanItems: [],
  recommendationItems: [],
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
    projectCardTitle: "Dự án Toàn trung tâm",
    managerCardTitle: "Tổng quan trung tâm tuần này",
  },
};
