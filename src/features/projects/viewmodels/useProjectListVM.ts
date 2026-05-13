import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IProject } from "../models/IProject";
import ProjectRepository from "../repositories/ProjectRepository";
import ProjectService from "../services/ProjectService";
import type { IProjectScopeInfo } from "../services/ProjectService";
import SyncRepository from "../repositories/SyncRepository";
import SyncService from "../services/SyncService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { safeAction, removeVietnameseTones, createLogger } from "@core/helper";
import { useToast } from "@core/ui";
import WorklogRepository from "@features/reports/repositories/WorklogRepository";
import type { IWorklog } from "@features/reports/models/IWorklog";
import { getCurrentWeek, getWeekRange } from "@features/reports/services/WeekHelper";

export type ProjectTimeFilterMode = "week" | "month" | "quarter" | "year";

const logger = createLogger("ProjectListVM");

interface IDateRange {
  start: Date;
  end: Date;
}

function getProjectTimeRange(
  mode: ProjectTimeFilterMode,
  week: number,
  year: number,
  month: number,
  quarter: number,
): IDateRange {
  if (mode === "week") {
    const range = getWeekRange(week, year);
    const start = new Date(range.start);
    start.setHours(0, 0, 0, 0);

    const end = new Date(range.end);
    end.setDate(end.getDate() + 2);
    end.setHours(23, 59, 59, 999);

    return { start, end };
  }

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

function parseProjectDate(value?: string): Date | null {
  if (!value) return null;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isProjectCreatedInRange(project: IProject, range: IDateRange): boolean {
  const createdDate = parseProjectDate(project.createdAt || project.startDate);
  if (!createdDate) return false;

  return createdDate >= range.start && createdDate <= range.end;
}

export const useProjectListVM = (
  context: WebPartContext,
  currentUserEmail: string,
) => {
  const repoRef = React.useRef(new ProjectRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const syncRepoRef = React.useRef(new SyncRepository(context));
  const worklogRepoRef = React.useRef(new WorklogRepository(context));
  const serviceRef = React.useRef(
    new ProjectService(repoRef.current, deptRepoRef.current),
  );
  const syncServiceRef = React.useRef(new SyncService(syncRepoRef.current));

  const toast = useToast();

  // ── State ──────────────────────────────────────────────────────────────────
  const [projects, setProjects] = React.useState<IProject[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [scopeInfo, setScopeInfo] = React.useState<IProjectScopeInfo | null>(null);
  const [deptEmails, setDeptEmails] = React.useState<string[]>([]);
  const [roleResolved, setRoleResolved] = React.useState(false);
  const [isMember, setIsMember] = React.useState(false);

  // ── Time filter & worklog-based project filtering ─────────────────────────
  const initialWeek = getCurrentWeek();
  const [timeFilterMode, setTimeFilterMode] = React.useState<ProjectTimeFilterMode>("year");
  const [currentWeek, setCurrentWeek] = React.useState(initialWeek.week);
  const [currentYear, setCurrentYear] = React.useState(() => new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = React.useState(() => new Date().getMonth() + 1);
  const [currentQuarter, setCurrentQuarter] = React.useState(() => Math.floor(new Date().getMonth() / 3) + 1);
  // null = not yet loaded, Set = loaded (may be empty)
  const [worklogProjectIds, setWorklogProjectIds] = React.useState<Set<number> | null>(null);
  const [worklogLoading, setWorklogLoading] = React.useState(false);

  // ── Scope / role detection ─────────────────────────────────────────────────
  React.useEffect(() => {
    if (!currentUserEmail) return;
    const normalizedEmail = currentUserEmail.toLowerCase();
    void Promise.all([
      serviceRef.current.getScopeInfo(normalizedEmail),
      deptRepoRef.current.isMemberOfCenter(normalizedEmail),
    ])
      .then(async ([info, memberOfCenter]) => {
        setScopeInfo(info);
        setIsMember(memberOfCenter);
        if (info.role === SRMRole.UnitManager && info.departmentCode) {
           const emails = await deptRepoRef.current.getEmailsByDeptCode(info.departmentCode);
           setDeptEmails(emails);
        }
        setRoleResolved(true);
        logger.table({ email: currentUserEmail, role: info.role, scope: info.scope, isMember: memberOfCenter });
      })
      .catch((err) => {
        logger.error("getScopeInfo error:", err);
        setRoleResolved(true);
      });
  }, [currentUserEmail]);

  // ── Data loading ───────────────────────────────────────────────────────────
  const load = React.useCallback(async () => {
    if (!scopeInfo) return;
    setLoading(true);
    setError(null);
    const result = await safeAction(
      () => serviceRef.current.getProjectsByScope(currentUserEmail, scopeInfo),
      "Tải danh sách dự án",
    );
    if (!result.success) {
      setError(result.error);
    } else {
      setProjects(result.data);
    }
    setLoading(false);
  }, [scopeInfo, currentUserEmail]);

  React.useEffect(() => {
    if (roleResolved && scopeInfo) load();
  }, [roleResolved, scopeInfo, load]);

  // ── Load worklog project IDs ──────────────────────────────────────────────
  const loadWorklogProjectIds = React.useCallback(async () => {
    if (!scopeInfo || !roleResolved) return;
    setWorklogLoading(true);
    setWorklogProjectIds(null);
    try {
      const repo = worklogRepoRef.current;
      let worklogs: IWorklog[];

      // Helper: load worklogs for a single week with scope
      const loadByWeek = async (w: number, y: number): Promise<IWorklog[]> => {
        if (scopeInfo.role === SRMRole.Manager) {
          return repo.getByWeek(w, y);
        }
        if (scopeInfo.role === SRMRole.UnitManager && deptEmails.length > 0) {
          return repo.getByWeekForEmails(w, y, deptEmails);
        }
        return repo.getByWeekForEmployee(w, y, currentUserEmail);
      };

      // Helper: load worklogs for a year with scope
      const loadByYear = async (y: number): Promise<IWorklog[]> => {
        if (scopeInfo.role === SRMRole.Manager) {
          return repo.getByYear(y);
        }
        if (scopeInfo.role === SRMRole.UnitManager && deptEmails.length > 0) {
          return repo.getByYearForEmails(y, deptEmails);
        }
        return repo.getByYearForEmails(y, [currentUserEmail]);
      };

      if (timeFilterMode === "week") {
        worklogs = await loadByWeek(currentWeek, currentYear);
      } else {
        // For month/quarter/year: load by year(s), then filter client-side
        const years = timeFilterMode === "month" && currentMonth === 1
          ? [currentYear - 1, currentYear]
          : timeFilterMode === "month" && currentMonth === 12
            ? [currentYear, currentYear + 1]
            : timeFilterMode === "quarter" && currentQuarter === 1
              ? [currentYear - 1, currentYear]
              : timeFilterMode === "quarter" && currentQuarter === 4
                ? [currentYear, currentYear + 1]
                : [currentYear];

        const allWorklogs = (await Promise.all(years.map(loadByYear))).flat();
        // Deduplicate
        const seen = new Map<number, IWorklog>();
        allWorklogs.forEach((w) => seen.set(w.id, w));
        worklogs = Array.from(seen.values());

        // Filter by date range for month/quarter
        if (timeFilterMode === "month") {
          const rangeStart = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0, 0);
          const rangeEnd = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);
          worklogs = worklogs.filter((w) => {
            const wr = getWeekRange(w.week, w.year);
            const wStart = new Date(wr.start); wStart.setHours(0, 0, 0, 0);
            const wEnd = new Date(wr.end); wEnd.setDate(wEnd.getDate() + 2); wEnd.setHours(23, 59, 59, 999);
            return wStart <= rangeEnd && wEnd >= rangeStart;
          });
        } else if (timeFilterMode === "quarter") {
          const startMonth = (currentQuarter - 1) * 3;
          const rangeStart = new Date(currentYear, startMonth, 1, 0, 0, 0, 0);
          const rangeEnd = new Date(currentYear, startMonth + 3, 0, 23, 59, 59, 999);
          worklogs = worklogs.filter((w) => {
            const wr = getWeekRange(w.week, w.year);
            const wStart = new Date(wr.start); wStart.setHours(0, 0, 0, 0);
            const wEnd = new Date(wr.end); wEnd.setDate(wEnd.getDate() + 2); wEnd.setHours(23, 59, 59, 999);
            return wStart <= rangeEnd && wEnd >= rangeStart;
          });
        }
        // year mode: no further filtering needed
      }

      const ids = new Set<number>();
      worklogs.forEach((w) => { if (w.projectId) ids.add(w.projectId); });
      setWorklogProjectIds(ids);
    } catch (err) {
      logger.error("loadWorklogProjectIds failed:", err);
      setWorklogProjectIds(new Set());
    }
    setWorklogLoading(false);
  }, [scopeInfo, roleResolved, currentUserEmail, deptEmails, timeFilterMode, currentWeek, currentYear, currentMonth, currentQuarter]);

  React.useEffect(() => {
    if (roleResolved && scopeInfo) void loadWorklogProjectIds();
  }, [roleResolved, scopeInfo, loadWorklogProjectIds]);

  const projectTimeRange = React.useMemo(
    () => getProjectTimeRange(timeFilterMode, currentWeek, currentYear, currentMonth, currentQuarter),
    [timeFilterMode, currentWeek, currentYear, currentMonth, currentQuarter],
  );

  // ── Filtered ───────────────────────────────────────────────────────────────
  const filteredProjects = React.useMemo(() => {
    let list = projects;

    list = list.filter(
      (p) =>
        isProjectCreatedInRange(p, projectTimeRange) ||
        (worklogProjectIds?.has(p.id) ?? false),
    );

    if (searchTerm.trim()) {
      const q = removeVietnameseTones(searchTerm.trim().toLowerCase());
      list = list.filter(
        (p) =>
          removeVietnameseTones(p.title.toLowerCase()).includes(q) ||
          removeVietnameseTones(p.customer.toLowerCase()).includes(q) ||
          (p.internalCode && removeVietnameseTones(p.internalCode.toLowerCase()).includes(q)) ||
          (p.projectCode && removeVietnameseTones(p.projectCode.toLowerCase()).includes(q)) ||
          (p.syncReference && removeVietnameseTones(p.syncReference.toLowerCase()).includes(q)) ||
          (p.am && p.am.toLowerCase().includes(q)),
      );
    }

    return list;
  }, [projects, searchTerm, worklogProjectIds, projectTimeRange]);

  // ── Computed permissions ───────────────────────────────────────────────────
  const isManager = scopeInfo?.role === SRMRole.Manager;
  const isUnitManager = scopeInfo?.role === SRMRole.UnitManager;
  const canCreate = isManager || isUnitManager;

  // Pre-compute edit permissions for all loaded projects
  const [editableMap, setEditableMap] = React.useState<Record<number, boolean>>({});

  React.useEffect(() => {
    if (!scopeInfo || projects.length === 0) return;
    let cancelled = false;

    const resolveAll = () => {
      const map: Record<number, boolean> = {};
      projects.forEach((p) => {
         map[p.id] = serviceRef.current.canEdit(scopeInfo.role, p, currentUserEmail, deptEmails);
      });
      if (!cancelled) setEditableMap(map);
    };

    resolveAll();
    return () => { cancelled = true; };
  }, [projects, scopeInfo, currentUserEmail, deptEmails]);

  const canEditProject = React.useCallback(
    (project: IProject) => editableMap[project.id] ?? false,
    [editableMap],
  );

  // ── CRUD handlers ──────────────────────────────────────────────────────────
  const handleDelete = React.useCallback(
    async (id: number) => {
      const result = await safeAction(
        () => serviceRef.current.delete(id),
        "Xóa dự án",
      );
      if (!result.success) {
        toast.error(result.error, { title: "Xóa thất bại" });
        return false;
      }
      toast.success("Đã xóa dự án.");
      await load();
      return true;
    },
    [load, toast],
  );

  const updateProjectInList = React.useCallback(
    (id: number, partialData: Partial<IProject>) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...partialData } : p)),
      );
    },
    [],
  );

  return {
    projects,
    filteredProjects,
    loading,
    error,
    reload: load,

    searchTerm,
    setSearchTerm,

    // Time filter
    timeFilterMode,
    setTimeFilterMode,
    currentWeek,
    setCurrentWeek,
    currentYear,
    setCurrentYear,
    currentMonth,
    setCurrentMonth,
    currentQuarter,
    setCurrentQuarter,

    // Worklog-based filtering
    worklogProjectIds,
    worklogLoading,

    scopeInfo,
    isManager,
    isUnitManager,
    canCreate,
    canView: roleResolved && (isManager || isUnitManager || isMember),
    roleResolved,
    service: serviceRef.current,
    syncRepo: syncRepoRef.current,
    syncService: syncServiceRef.current,

    canEditProject,
    handleDelete,
    updateProjectInList,
    worklogRepo: worklogRepoRef.current,
    deptEmails,
  };
};

export type UseProjectListVMReturn = ReturnType<typeof useProjectListVM>;
