import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IWorklog, ActivityType } from "../models/IWorklog";
import type { IPlan } from "@features/plans";
import { PlanRepository } from "@features/plans";
import WorklogRepository from "../repositories/WorklogRepository";
import WeeklyReportRepository from "../repositories/WeeklyReportRepository";
import PinnedItemsRepository from "../repositories/PinnedItemsRepository";
import WorklogService from "../services/WorklogService";
import type { IWorklogScopeInfo, WorklogScope } from "../services/WorklogService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { ProjectRepository, type IProject } from "@features/projects";
import type { IPinnedItems } from "../models/IPinnedItems";
import { getCurrentWeek, getWeekRange } from "../services/WeekHelper";
import { safeAction, removeVietnameseTones, createLogger } from "@core/helper";
import { useToast } from "@core/ui";

export interface IMyProjectStatus {
  project: IProject;
  hasWorklogThisWeek: boolean;
}

export interface IMyPlanStatus {
  plan: IPlan;
  hasWorklogThisWeek: boolean;
}

export type MainTab = "work" | "logs";
export type WorklogTimeFilterMode = "week" | "month" | "quarter" | "year";

const logger = createLogger("WorklogListVM");

function getQuarter(date: Date): number {
  return Math.floor(date.getMonth() / 3) + 1;
}

function getDateRangeForTimeFilter(
  mode: WorklogTimeFilterMode,
  year: number,
  month: number,
  quarter: number,
): { start: Date; end: Date } | null {
  if (mode === "week") return null;

  if (mode === "month") {
    return {
      start: new Date(year, month - 1, 1, 0, 0, 0, 0),
      end: new Date(year, month, 0, 23, 59, 59, 999),
    };
  }

  if (mode === "quarter") {
    const startMonth = (quarter - 1) * 3;
    return {
      start: new Date(year, startMonth, 1, 0, 0, 0, 0),
      end: new Date(year, startMonth + 3, 0, 23, 59, 59, 999),
    };
  }

  return {
    start: new Date(year, 0, 1, 0, 0, 0, 0),
    end: new Date(year, 11, 31, 23, 59, 59, 999),
  };
}

function worklogOverlapsDateRange(worklog: IWorklog, start: Date, end: Date): boolean {
  const range = getWeekRange(worklog.week, worklog.year);
  const worklogStart = new Date(range.start);
  worklogStart.setHours(0, 0, 0, 0);

  const worklogEnd = new Date(range.end);
  worklogEnd.setDate(worklogEnd.getDate() + 2);
  worklogEnd.setHours(23, 59, 59, 999);

  return worklogStart <= end && worklogEnd >= start;
}

function getYearsForTimeFilter(
  mode: WorklogTimeFilterMode,
  year: number,
  month: number,
  quarter: number,
): number[] {
  if (mode === "month") {
    if (month === 1) return [year - 1, year];
    if (month === 12) return [year, year + 1];
    return [year];
  }

  if (mode === "quarter") {
    if (quarter === 1) return [year - 1, year];
    if (quarter === 4) return [year, year + 1];
    return [year];
  }

  return [year];
}

function uniqueWorklogs(worklogs: IWorklog[]): IWorklog[] {
  const map = new Map<number, IWorklog>();
  worklogs.forEach((worklog) => map.set(worklog.id, worklog));
  return Array.from(map.values());
}

export const useWorklogListVM = (
  context: WebPartContext,
  currentUserEmail: string,
) => {
  const worklogRepoRef = React.useRef(new WorklogRepository(context));
  const planRepoRef = React.useRef(new PlanRepository(context));
  const reportRepoRef = React.useRef(new WeeklyReportRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const projectRepoRef = React.useRef(new ProjectRepository(context));
  const pinnedRepoRef = React.useRef(new PinnedItemsRepository(context));
  const serviceRef = React.useRef(
    new WorklogService(
      worklogRepoRef.current,
      planRepoRef.current,
      reportRepoRef.current,
      deptRepoRef.current,
    ),
  );

  const toast = useToast();

  // ── State ──────────────────────────────────────────────────────────────────
  const [worklogs, setWorklogs] = React.useState<IWorklog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");

  const initial = getCurrentWeek();
  const [currentWeek, setCurrentWeek] = React.useState(initial.week);
  const [currentYear, setCurrentYear] = React.useState(initial.year);
  const [timeFilterMode, setTimeFilterMode] = React.useState<WorklogTimeFilterMode>("year");
  const [currentMonth, setCurrentMonth] = React.useState(() => new Date().getMonth() + 1);
  const [currentQuarter, setCurrentQuarter] = React.useState(() => getQuarter(new Date()));

  // Filter state — thay thế activeTypeTab đơn
  const [filterTypes, setFilterTypes] = React.useState<ActivityType[]>([]);
  const [filterRiskOnly, setFilterRiskOnly] = React.useState(false);
  const [filterEmployeeEmail, setFilterEmployeeEmail] = React.useState<string | null>(null);

  // Main tab state
  const [activeMainTab, setActiveMainTab] = React.useState<MainTab>("work");

  const [viewScope, setViewScope] = React.useState<WorklogScope>("own");
  const [scopeInfo, setScopeInfo] = React.useState<IWorklogScopeInfo | null>(null);
  const [roleResolved, setRoleResolved] = React.useState(false);
  const [isMember, setIsMember] = React.useState(false);
  const [myProjectStatuses, setMyProjectStatuses] = React.useState<IMyProjectStatus[]>([]);
  const [myPlanStatuses, setMyPlanStatuses] = React.useState<IMyPlanStatus[]>([]);
  const [allProjects, setAllProjects] = React.useState<IProject[]>([]);

  // ── Pinned state (persisted to LST_REP_PinnedItems) ───────────────────────
  const pinnedDataRef = React.useRef<IPinnedItems | null>(null);
  const [pinnedProjectIds, setPinnedProjectIds] = React.useState<number[]>([]);
  const [pinnedPlanIds, setPinnedPlanIds] = React.useState<number[]>([]);

  // ── Role resolution ────────────────────────────────────────────────────────
  React.useEffect(() => {
    if (!currentUserEmail) return;
    const normalizedEmail = currentUserEmail.toLowerCase();
    void Promise.all([
      serviceRef.current.getScopeInfo(normalizedEmail),
      deptRepoRef.current.isMemberOfCenter(normalizedEmail),
    ])
      .then(([info, memberOfCenter]) => {
        setScopeInfo(info);
        setIsMember(memberOfCenter);
        setViewScope("own");
        setRoleResolved(true);
        logger.log("Scope resolved:", info, "isMember:", memberOfCenter);
      })
      .catch((err) => {
        logger.error("getScopeInfo error:", err);
        setRoleResolved(true);
      });
  }, [currentUserEmail]);

  // ── Load pins từ SP sau khi role resolved ─────────────────────────────────
  React.useEffect(() => {
    if (!currentUserEmail) return;
    void pinnedRepoRef.current.getByUser(currentUserEmail).then((data) => {
      if (data) {
        pinnedDataRef.current = data;
        setPinnedProjectIds(data.projectIds);
        setPinnedPlanIds(data.planIds);
      } else {
        pinnedDataRef.current = { userEmail: currentUserEmail, projectIds: [], planIds: [] };
      }
    }).catch(err => {
      logger.error("Failed to load pinned items:", err);
      toast.error("Không thể tải danh sách ghim.");
    });
  }, [currentUserEmail, toast]);

  // ── Serial upsert queue: đảm bảo chỉ 1 upsert chạy tại một thời điểm ─────
  const upsertQueueRef = React.useRef<Promise<void>>(Promise.resolve());

  // ── Toggle pin (optimistic update + serial queue) ─────────────────────────
  const togglePin = React.useCallback(
    (type: "project" | "plan", id: number) => {
      const current = pinnedDataRef.current ?? { userEmail: currentUserEmail, projectIds: [], planIds: [] };

      let nextProjectIds = [...current.projectIds];
      let nextPlanIds = [...current.planIds];

      if (type === "project") {
        nextProjectIds = nextProjectIds.includes(id)
          ? nextProjectIds.filter((i) => i !== id)
          : [...nextProjectIds, id];
      } else {
        nextPlanIds = nextPlanIds.includes(id)
          ? nextPlanIds.filter((i) => i !== id)
          : [...nextPlanIds, id];
      }

      const updated: IPinnedItems = { ...current, projectIds: nextProjectIds, planIds: nextPlanIds };
      pinnedDataRef.current = updated;

      // Optimistic update — cập nhật UI ngay
      setPinnedProjectIds(nextProjectIds);
      setPinnedPlanIds(nextPlanIds);

      // Serial queue: request mới chờ request trước xong rồi mới chạy với data MỚI NHẤT
      upsertQueueRef.current = upsertQueueRef.current
        .then(async () => {
          const latestData = pinnedDataRef.current!;
          const savedId = await pinnedRepoRef.current.upsert(latestData);
          // Cập nhật id vào ref (không mutate param đã truyền vào upsert)
          if (!latestData.id) {
            pinnedDataRef.current = { ...latestData, id: savedId };
          }
        })
        .catch((err) => {
          const queueLogger = createLogger("useWorklogListVM");
          queueLogger.error("togglePin upsert failed:", err);
          // Rollback về state trước khi toggle
          setPinnedProjectIds(current.projectIds);
          setPinnedPlanIds(current.planIds);
          pinnedDataRef.current = current;
          toast.error("Không thể lưu trạng thái ghim. Vui lòng thử lại.");
        });
    },
    [currentUserEmail, toast],
  );

  // ── Data loading ───────────────────────────────────────────────────────────
  const load = React.useCallback(async () => {
    if (!scopeInfo) return;
    setLoading(true);
    setError(null);

    const overrideScope: IWorklogScopeInfo = { ...scopeInfo, scope: viewScope };

    const result = await safeAction(
      async () => {
        if (timeFilterMode === "week") {
          return serviceRef.current.getWorklogsByWeek(
            currentWeek,
            currentYear,
            currentUserEmail,
            overrideScope,
          );
        }

        const years = getYearsForTimeFilter(
          timeFilterMode,
          currentYear,
          currentMonth,
          currentQuarter,
        );
        const worklogsByYear = await Promise.all(
          years.map((year) =>
            serviceRef.current.getWorklogsByYear(
              year,
              currentUserEmail,
              overrideScope,
            ),
          ),
        );
        const yearWorklogs = uniqueWorklogs(
          worklogsByYear.reduce<IWorklog[]>((acc, items) => acc.concat(items), []),
        );

        const range = getDateRangeForTimeFilter(
          timeFilterMode,
          currentYear,
          currentMonth,
          currentQuarter,
        );

        if (!range || timeFilterMode === "year") {
          return yearWorklogs;
        }

        return yearWorklogs.filter((worklog) =>
          worklogOverlapsDateRange(worklog, range.start, range.end),
        );
      },
      "Tải nhật ký công việc",
    );
    if (!result.success) {
      setError(result.error);
    } else {
      setWorklogs(result.data);
    }
    setLoading(false);
  }, [
    scopeInfo,
    timeFilterMode,
    currentWeek,
    currentMonth,
    currentQuarter,
    currentYear,
    currentUserEmail,
    viewScope,
  ]);

  React.useEffect(() => {
    if (roleResolved && scopeInfo) load();
  }, [roleResolved, scopeInfo, load]);

  // ── My Projects (chỉ load khi là Employee) ─────────────────────────────────
  React.useEffect(() => {
    if (!roleResolved || !scopeInfo) return;
    if (!currentUserEmail) return;

    const normalizedEmail = currentUserEmail.toLowerCase();
    void projectRepoRef.current.getAll().then((allProjects) => {
      setAllProjects(allProjects);
      const mine = allProjects.filter(
        (p) =>
          !p.isDeleted &&
          ((p.leaderEmail && p.leaderEmail.toLowerCase() === normalizedEmail) ||
            p.memberEmails.some((e) => e.toLowerCase() === normalizedEmail)),
      );

      setMyProjectStatuses((prev) =>
        mine.map((project) => {
          const existing = prev.find((s) => s.project.id === project.id);
          return { project, hasWorklogThisWeek: existing?.hasWorklogThisWeek ?? false };
        }),
      );
    }).catch(err => {
      logger.error("Failed to load user projects for status check:", err);
      toast.error("Không thể tải danh sách dự án của bạn.");
    });
  }, [roleResolved, scopeInfo, currentUserEmail, toast]);

  // ── My Plans (chỉ load khi là Employee) ─────────────────────────────────
  React.useEffect(() => {
    if (!roleResolved || !scopeInfo) return;
    if (!currentUserEmail) return;

    void planRepoRef.current.getByCreator(currentUserEmail).then((plans) => {
      setMyPlanStatuses((prev) =>
        plans.map((plan) => {
          const existing = prev.find((s) => s.plan.id === plan.id);
          return { plan, hasWorklogThisWeek: existing?.hasWorklogThisWeek ?? false };
        }),
      );
    }).catch(err => {
      logger.error("Failed to load user plans for status check:", err);
      toast.error("Không thể tải danh sách kế hoạch của bạn.");
    });
  }, [roleResolved, scopeInfo, currentUserEmail, toast]);

  // ── Sync myProjectStatuses khi worklogs thay đổi ─────────────────────────
  // FIX: thêm myProjectStatuses.length vào deps để xử lý race condition
  // khi worklogs tải xong trước danh sách dự án (effect return early vì length === 0
  // rồi không bao giờ chạy lại). Dùng .length thay vì full array để tránh infinite loop.
  React.useEffect(() => {
    if (myProjectStatuses.length === 0 || !currentUserEmail) return;
    const normalizedEmail = currentUserEmail.toLowerCase();
    const reportedProjectIds = new Set(
      worklogs
        .filter((w) => w.activityType === "Project" && w.projectId && w.employeeEmail.toLowerCase() === normalizedEmail)
        .map((w) => w.projectId as number),
    );
    setMyProjectStatuses((prev) =>
      prev.map((s) => ({
        ...s,
        hasWorklogThisWeek: reportedProjectIds.has(s.project.id),
      })),
    );
  }, [worklogs, myProjectStatuses.length, currentUserEmail]);

  // ── Sync myPlanStatuses khi worklogs thay đổi ────────────────────────────
  // FIX: tương tự race condition fix cho plans
  React.useEffect(() => {
    if (myPlanStatuses.length === 0 || !currentUserEmail) return;
    const normalizedEmail = currentUserEmail.toLowerCase();
    const reportedPlanIds = new Set(
      worklogs
        .filter((w) => w.planId && w.employeeEmail.toLowerCase() === normalizedEmail)
        .map((w) => w.planId as number),
    );
    setMyPlanStatuses((prev) =>
      prev.map((s) => ({
        ...s,
        hasWorklogThisWeek: reportedPlanIds.has(s.plan.id),
      })),
    );
  }, [worklogs, myPlanStatuses.length, currentUserEmail]);

  // ── Filtered ───────────────────────────────────────────────────────────────
  const employeeOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    worklogs.forEach((w) => {
      if (w.employeeEmail && w.employeeName) {
        map.set(w.employeeEmail.toLowerCase(), w.employeeName);
      }
    });
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [worklogs]);

  const filteredWorklogs = React.useMemo(() => {
    let list = worklogs;

    if (filterTypes.length > 0) {
      list = list.filter((w) => filterTypes.includes(w.activityType));
    }

    if (filterRiskOnly) {
      list = list.filter((w) => !!w.risk && w.risk.trim().length > 0);
    }

    if (filterEmployeeEmail) {
      list = list.filter(
        (w) => w.employeeEmail.toLowerCase() === filterEmployeeEmail.toLowerCase()
      );
    }

    if (searchTerm.trim()) {
      const q = removeVietnameseTones(searchTerm.trim().toLowerCase());
      list = list.filter(
        (w) =>
          removeVietnameseTones(w.description.toLowerCase()).includes(q) ||
          removeVietnameseTones((w.projectTitle || "").toLowerCase()).includes(q) ||
          removeVietnameseTones((w.planTitle || "").toLowerCase()).includes(q) ||
          removeVietnameseTones(w.employeeName.toLowerCase()).includes(q),
      );
    }

    return list;
  }, [worklogs, filterTypes, filterRiskOnly, filterEmployeeEmail, searchTerm]);

  const activeFilterCount =
    filterTypes.length + (filterRiskOnly ? 1 : 0) + (filterEmployeeEmail ? 1 : 0);

  // ── Permissions ────────────────────────────────────────────────────────────
  const isManager = scopeInfo?.role === SRMRole.Manager;
  const isUnitManager = scopeInfo?.role === SRMRole.UnitManager;
  const isEmployee = scopeInfo?.role === SRMRole.Employee;

  const canViewDepartment =
    isUnitManager ||
    (isManager &&
      !!scopeInfo?.departmentCode &&
      scopeInfo.departmentCode.toUpperCase() !== "TVGP");

  const canViewCenter = isManager;

  const canEditWorklog = React.useCallback(
    (worklog: IWorklog) =>
      worklog.employeeEmail.toLowerCase() === currentUserEmail.toLowerCase(),
    [currentUserEmail],
  );

  // ── CRUD handlers ──────────────────────────────────────────────────────────
  const handleDelete = React.useCallback(
    async (id: number) => {
      let deletedWorklog: IWorklog | undefined;
      try {
        deletedWorklog = await worklogRepoRef.current.getById(id);
      } catch (err) {
        logger.warn("Could not load worklog before delete for history:", err);
      }

      const result = await safeAction(
        () => serviceRef.current.delete(id, currentUserEmail),
        "Xóa nhật ký",
      );
      if (!result.success) {
        toast.error(result.error, { title: "Xóa thất bại" });
        return false;
      }
      toast.success("Đã xóa nhật ký công việc.");
      if (deletedWorklog) {
        const actorName = deletedWorklog.employeeName || currentUserEmail || "Nhân viên";
        const details = `• ${actorName} đã xóa báo cáo công việc: ${deletedWorklog.description || "(không có mô tả)"}`;
        const historyTasks: Promise<void>[] = [];

        if (deletedWorklog.projectId) {
          historyTasks.push(
            projectRepoRef.current.addHistory(
              deletedWorklog.projectId,
              "Xóa báo cáo công việc",
              details,
            ),
          );
        }
        if (deletedWorklog.planId) {
          historyTasks.push(
            planRepoRef.current.addHistory(
              deletedWorklog.planId,
              "Xóa báo cáo công việc",
              details,
            ),
          );
        }

        if (historyTasks.length > 0) {
          await Promise.allSettled(historyTasks);
        }
      }
      await load();
      return true;
    },
    [load, toast, currentUserEmail],
  );

  // ── Lọc theo thời gian & Tìm kiếm (Time Filter & Search) ───────────────────
  const { filteredProjects, filteredPlans } = React.useMemo(() => {
    const periodRange = getDateRangeForTimeFilter(
      timeFilterMode,
      currentYear,
      currentMonth,
      currentQuarter,
    );

    const weekRange = getWeekRange(currentWeek, currentYear);
    const weekStart = new Date(periodRange?.start || weekRange.start);
    weekStart.setHours(0, 0, 0, 0);

    const weekEnd = new Date(periodRange?.end || weekRange.end);
    if (!periodRange) {
      weekEnd.setDate(weekEnd.getDate() + 2);
    }
    weekEnd.setHours(23, 59, 59, 999);

    let _projects = myProjectStatuses.filter((s) => {
      if (s.project.startDate) {
        const start = new Date(s.project.startDate);
        if (!isNaN(start.getTime()) && start > weekEnd) return false;
      }
      return true;
    });

    let _plans = myPlanStatuses.filter((s) => {
      if (s.plan.createdAt) {
        const created = new Date(s.plan.createdAt);
        if (!isNaN(created.getTime()) && created > weekEnd) return false;
      }
      if (s.plan.endDate) {
        const end = new Date(s.plan.endDate);
        if (!isNaN(end.getTime()) && end < weekStart) return false;
      }
      return true;
    });

    if (searchTerm.trim()) {
      const q = removeVietnameseTones(searchTerm.trim().toLowerCase());
      _projects = _projects.filter(
        (s) =>
          removeVietnameseTones(s.project.title.toLowerCase()).includes(q) ||
          removeVietnameseTones((s.project.projectCode || "").toLowerCase()).includes(q) ||
          removeVietnameseTones((s.project.internalCode || "").toLowerCase()).includes(q),
      );
      _plans = _plans.filter(
        (s) =>
          removeVietnameseTones(s.plan.title.toLowerCase()).includes(q),
      );
    }

    return { filteredProjects: _projects, filteredPlans: _plans };
  }, [
    myProjectStatuses,
    myPlanStatuses,
    timeFilterMode,
    currentWeek,
    currentMonth,
    currentQuarter,
    currentYear,
    searchTerm,
  ]);

  return {
    worklogs,
    filteredWorklogs,
    loading,
    error,
    reload: load,

    searchTerm,
    setSearchTerm,

    currentWeek,
    currentYear,
    timeFilterMode,
    currentMonth,
    currentQuarter,
    setCurrentWeek,
    setCurrentYear,
    setTimeFilterMode,
    setCurrentMonth,
    setCurrentQuarter,

    filterTypes,
    setFilterTypes,
    filterRiskOnly,
    setFilterRiskOnly,
    filterEmployeeEmail,
    setFilterEmployeeEmail,
    employeeOptions,
    activeFilterCount,

    activeMainTab,
    setActiveMainTab,

    viewScope,
    setViewScope,

    scopeInfo,
    isManager,
    isUnitManager,
    isEmployee,
    canCreate: roleResolved && isMember,
    canView: roleResolved && (isManager || isUnitManager || isMember),
    canViewDepartment,
    canViewCenter,
    canEditWorklog,
    roleResolved,
    service: serviceRef.current,
    myProjectStatuses: filteredProjects,
    myPlanStatuses: filteredPlans,
    allProjects,

    pinnedProjectIds,
    pinnedPlanIds,
    togglePin,

    handleDelete,
  };
};

export type UseWorklogListVMReturn = ReturnType<typeof useWorklogListVM>;
