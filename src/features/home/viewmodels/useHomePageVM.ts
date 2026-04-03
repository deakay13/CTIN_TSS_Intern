import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import WorklogRepository from "@features/reports/repositories/WorklogRepository";
import PlanRepository from "@features/reports/repositories/PlanRepository";
import WeeklyReportRepository from "@features/reports/repositories/WeeklyReportRepository";
import type { IWeeklyReport } from "@features/reports/models/IWorklog";
import DepartmentRepository, {
  SRMRole,
} from "@core/repositories/DepartmentRepository";
import WorklogService from "@features/reports/services/WorklogService";
import ProjectRepository from "@features/projects/repositories/ProjectRepository";
import ProjectService from "@features/projects/services/ProjectService";
import { getCurrentWeek } from "@features/reports/services/WeekHelper";
import { safeAction, createLogger } from "@core/helper";
import type { IProject } from "@features/projects/models/IProject";

const logger = createLogger("HomePageVM");

import type {
  IHomeEffortBreakdown,
  IHomeManagerSummary,
  IHomeCategoryBreakdown,
} from "../models/IHomeDashboard";
import {
  EMPTY_EFFORT_BREAKDOWN,
  EMPTY_MANAGER_SUMMARY,
  EMPTY_CATEGORY_BREAKDOWN,
  HOME_ROLE_META,
} from "../constants/homeDashboard.constants";

const sortProjectsForRole = (
  projects: IProject[],
  role: SRMRole,
  email: string,
): IProject[] => {
  if (role !== SRMRole.Employee) {
    return [...projects].sort((a, b) => (b.id || 0) - (a.id || 0));
  }

  return [...projects].sort((a, b) => {
    const aEmails = new Set([
      ...(a.leaderEmail ? [a.leaderEmail.toLowerCase()] : []),
      ...(a.memberEmails?.map((e) => e.toLowerCase()) ?? []),
    ]);
    const bEmails = new Set([
      ...(b.leaderEmail ? [b.leaderEmail.toLowerCase()] : []),
      ...(b.memberEmails?.map((e) => e.toLowerCase()) ?? []),
    ]);
    const aPriority = aEmails.has(email) ? 1 : 0;
    const bPriority = bEmails.has(email) ? 1 : 0;

    if (aPriority !== bPriority) return bPriority - aPriority;
    return (b.id || 0) - (a.id || 0);
  });
};

export const useHomePageVM = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  const worklogRepoRef = React.useRef(new WorklogRepository(context));
  const planRepoRef = React.useRef(new PlanRepository(context));
  const reportRepoRef = React.useRef(new WeeklyReportRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const projectRepoRef = React.useRef(new ProjectRepository(context));

  const worklogServiceRef = React.useRef(
    new WorklogService(
      worklogRepoRef.current,
      planRepoRef.current,
      reportRepoRef.current,
      deptRepoRef.current,
    ),
  );
  const projectServiceRef = React.useRef(
    new ProjectService(projectRepoRef.current, deptRepoRef.current),
  );

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [effortError, setEffortError] = React.useState<string | null>(null);
  const [projectsError, setProjectsError] = React.useState<string | null>(null);
  const [managerError, setManagerError] = React.useState<string | null>(null);
  const [categoryBreakdownError, setCategoryBreakdownError] = React.useState<string | null>(null);

  const [role, setRole] = React.useState<SRMRole>(SRMRole.Employee);
  const [personalEffort, setPersonalEffort] = React.useState(0);
  const [effortBreakdown, setEffortBreakdown] = React.useState<IHomeEffortBreakdown>(
    EMPTY_EFFORT_BREAKDOWN,
  );
  const [categoryBreakdown, setCategoryBreakdown] = React.useState<IHomeCategoryBreakdown>(
    EMPTY_CATEGORY_BREAKDOWN,
  );
  const [trackedProjects, setTrackedProjects] = React.useState<IProject[]>([]);
  const [managerSummary, setManagerSummary] = React.useState<IHomeManagerSummary>(
    EMPTY_MANAGER_SUMMARY,
  );
  const [selectedProjectId, setSelectedProjectId] = React.useState<number | null>(null);

  const [weeklyReports, setWeeklyReports] = React.useState<IWeeklyReport[]>([]);
  const [weeklyReportsError, setWeeklyReportsError] = React.useState<string | null>(null);
  const [weeklyReportsScopeLabel, setWeeklyReportsScopeLabel] = React.useState<string>("");

  const loadDashboard = React.useCallback(async () => {
    if (!currentUser?.email) return;

    setLoading(true);
    setError(null);
    setEffortError(null);
    setProjectsError(null);
    setManagerError(null);
    setCategoryBreakdownError(null);
    setRole(SRMRole.Employee);
    setPersonalEffort(0);
    setEffortBreakdown(EMPTY_EFFORT_BREAKDOWN);
    setCategoryBreakdown(EMPTY_CATEGORY_BREAKDOWN);
    setTrackedProjects([]);
    setManagerSummary(EMPTY_MANAGER_SUMMARY);
    setSelectedProjectId(null);
    setWeeklyReports([]);
    setWeeklyReportsError(null);
    setWeeklyReportsScopeLabel("");

    const email = currentUser.email.toLowerCase();
    const { week, year } = getCurrentWeek();

    try {
      const [worklogScopeResult, projectScopeResult] = await Promise.allSettled([
        worklogServiceRef.current.getScopeInfo(email),
        projectServiceRef.current.getScopeInfo(email),
      ]);

      if (worklogScopeResult.status === "rejected") {
        throw new Error("Không thể tải thông tin phân quyền người dùng.");
      }

      const scopeInfo = worklogScopeResult.value;
      const nextRole = scopeInfo.role;
      const isManager = nextRole === SRMRole.Manager;
      const isUnitManager = nextRole === SRMRole.UnitManager;

      setRole(nextRole);

      let scopeLabel = "cá nhân";
      if (nextRole === SRMRole.UnitManager) scopeLabel = "phòng ban";
      if (nextRole === SRMRole.Manager) scopeLabel = "toàn trung tâm";
      setWeeklyReportsScopeLabel(scopeLabel);

      const promises: Promise<any>[] = [
        safeAction(
          () =>
            worklogServiceRef.current.getWorklogsByWeek(week, year, email, {
              ...scopeInfo,
              scope: "own",
            }),
          "Tải dữ liệu personal worklog",
        ),
        safeAction(
          () =>
            projectServiceRef.current.getProjectsByScope(
              email,
              projectScopeResult.status === "fulfilled"
                ? projectScopeResult.value
                : undefined,
            ),
          "Tải danh sách dự án",
        ),
        safeAction(
          () =>
            worklogServiceRef.current.getWeeklyReports(
              week,
              year,
              email,
              scopeInfo
            ),
          "Tải dữ liệu báo cáo tuần"
        ),
      ];

      if (isManager || isUnitManager) {
        const managerScope = isManager ? "center" : "department";
        promises.push(
          safeAction(
            () =>
              worklogServiceRef.current.getWorklogsByWeek(week, year, email, {
                ...scopeInfo,
                scope: managerScope,
              }),
            "Tải dữ liệu team summary",
          ),
        );
      }

      const results = await Promise.allSettled(promises);

      const ownWorklogResult = results[0];
      if (ownWorklogResult.status === "fulfilled") {
        if (ownWorklogResult.value.success) {
          const logs = ownWorklogResult.value.data;
          let total = 0;
          const breakdown: IHomeEffortBreakdown = {
            Project: 0,
            Learning: 0,
            Seminar: 0,
            Other: 0,
            Total: 0,
          };

          logs.forEach((worklog: any) => {
            total += worklog.effort;
            if (
              worklog.activityType &&
              breakdown[worklog.activityType as keyof IHomeEffortBreakdown] !== undefined
            ) {
              breakdown[worklog.activityType as keyof IHomeEffortBreakdown] += worklog.effort;
            } else {
              breakdown.Other += worklog.effort;
            }
          });

          breakdown.Total = total;
          setPersonalEffort(total);
          setEffortBreakdown(breakdown);
        } else {
          setEffortError(ownWorklogResult.value.error);
        }
      } else {
        setEffortError(ownWorklogResult.reason?.message || "Lỗi hệ thống khi tải effort");
      }

      const projectsResult = results[1];
      if (projectsResult.status === "fulfilled") {
        if (projectsResult.value.success) {
          const allProjects = projectsResult.value.data;
          const sortedProjects = sortProjectsForRole(allProjects, nextRole, email);
          setTrackedProjects(sortedProjects);
        } else {
          setProjectsError(projectsResult.value.error);
        }
      } else {
        setProjectsError(projectsResult.reason?.message || "Lỗi hệ thống khi tải projects");
      }

      if (isManager || isUnitManager) {
        const teamResult = results[3];
        if (teamResult) {
          if (teamResult.status === "fulfilled") {
            if (teamResult.value.success) {
              const teamLogs = teamResult.value.data;
              let teamTotalEffort = 0;
              const userSet = new Set<string>();

              teamLogs.forEach((worklog: any) => {
                if (worklog.effort > 0) {
                  teamTotalEffort += worklog.effort;
                  userSet.add(worklog.employeeEmail.toLowerCase());
                }
              });

              setManagerSummary({
                headcount: userSet.size,
                totalEffort: teamTotalEffort,
              });
            } else {
              setManagerError(teamResult.value.error);
            }
          } else {
            setManagerError(teamResult.reason?.message || "Lỗi hệ thống khi tải tổng quan");
          }
        }
      }

      const weeklyResult = results[2];
      if (weeklyResult.status === "fulfilled") {
        if (weeklyResult.value.success) {
          setWeeklyReports(weeklyResult.value.data);
        } else {
          setWeeklyReportsError(weeklyResult.value.error);
        }
      } else {
        setWeeklyReportsError(weeklyResult.reason?.message || "Lỗi hệ thống khi tải báo cáo tuần");
      }

      // Xử lý logic Category Breakdown
      let breakdownLogs: any[] = [];
      if (isManager || isUnitManager) {
        const teamResult = results[3];
        if (teamResult && teamResult.status === "fulfilled" && teamResult.value.success) {
          breakdownLogs = teamResult.value.data;
        } else {
          setCategoryBreakdownError("Không thể tải dữ liệu team để xây dựng phân nhóm");
        }
      } else {
        if (ownWorklogResult.status === "fulfilled" && ownWorklogResult.value.success) {
          breakdownLogs = ownWorklogResult.value.data;
        } else {
          setCategoryBreakdownError("Không thể tải dữ liệu personal để xây dựng phân nhóm");
        }
      }

      const techMap = new Map<string | number, import("../models/IHomeDashboard").IHomeCategoryBreakdownItem>();
      const phaseMap = new Map<string | number, import("../models/IHomeDashboard").IHomeCategoryBreakdownItem>();
      const statusMap = new Map<string | number, import("../models/IHomeDashboard").IHomeCategoryBreakdownItem>();

      const addItem = (
        map: Map<string | number, import("../models/IHomeDashboard").IHomeCategoryBreakdownItem>,
        id: number | null | undefined,
        title: string | null | undefined,
        effort: number
      ) => {
        const key = id ? id : "unassigned";
        const label = id ? (title || "Không rõ") : "Chưa gán";

        const existing = map.get(key);
        if (existing) {
          existing.effort += effort;
          existing.worklogCount += 1;
        } else {
          map.set(key, { id: key, title: label, effort, worklogCount: 1 });
        }
      };

      breakdownLogs.forEach((worklog: any) => {
        if (worklog.effort > 0) {
          addItem(techMap, worklog.categoryId, worklog.categoryTitle, worklog.effort);
          addItem(phaseMap, worklog.phaseId, worklog.phaseTitle, worklog.effort);
          addItem(statusMap, worklog.statusId, worklog.statusTitle, worklog.effort);
        }
      });

      setCategoryBreakdown({
        technology: Array.from(techMap.values()),
        phase: Array.from(phaseMap.values()),
        status: Array.from(statusMap.values()),
      });

    } catch (err: any) {
      logger.error("loadDashboard error:", err);
      setError(err?.message || "Có lỗi xảy ra khi tải dữ liệu trang chủ.");
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  React.useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const roleMeta = HOME_ROLE_META[role];

  return {
    loading,
    error,
    effortError,
    projectsError,
    managerError,
    role,
    homeVariant: roleMeta.homeVariant,
    projectCardTitle: roleMeta.projectCardTitle,
    managerCardTitle: roleMeta.managerCardTitle,
    personalEffort,
    effortBreakdown,
    categoryBreakdown,
    categoryBreakdownError,
    trackedProjects,
    managerSummary,
    selectedProjectId,
    setSelectedProjectId,
    weeklyReports,
    weeklyReportsError,
    weeklyReportsScopeLabel,
    reload: loadDashboard,
  };
};

export type UseHomePageVMReturn = ReturnType<typeof useHomePageVM>;
