import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IProject } from "../models/IProject";
import ProjectRepository from "../repositories/ProjectRepository";
import ProjectService from "../services/ProjectService";
import type { IProjectScopeInfo } from "../services/ProjectService";
import SyncRepository from "../repositories/SyncRepository";
import SyncService from "../services/SyncService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { TSSRole } from "@core/repositories/DepartmentRepository";
import { safeAction, removeVietnameseTones, createLogger } from "@core/helper";
import { useToast } from "@core/ui";
import WorklogRepository from "@features/reports/repositories/WorklogRepository";
import type { IWorklog } from "@features/reports/models/IWorklog";
import { getCurrentWeek, getWeekRange } from "@features/reports/services/WeekHelper";

export type ProjectTimeFilterMode = "week" | "month" | "quarter" | "year";

const logger = createLogger("ProjectListVM");

// ── Worklog cache helpers (defined outside hook to avoid recreation on each render) ──
interface IWorklogCacheEntry {
  ids: Set<number>;
  latestMap: Record<number, string>;
  ts: number;
}
const WORKLOG_CACHE_TTL_MS = 60_000; // 60 seconds
const WORKLOG_CACHE_MAX_SIZE = 20;

function buildWorklogCacheKey(
  mode: ProjectTimeFilterMode,
  week: number,
  year: number,
  month: number,
  quarter: number,
  role: string,
  email: string,
  deptCode: string,
): string {
  return [mode, year, week, month, quarter, role, email, deptCode].join("|");
}

function getISOWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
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
  const [projectLatestWorklogMap, setProjectLatestWorklogMap] = React.useState<Record<number, string>>({});
  const [worklogLoading, setWorklogLoading] = React.useState(false);
  const worklogCacheRef = React.useRef<Map<string, IWorklogCacheEntry>>(new Map());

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
        if (info.role === TSSRole.UnitManager && info.departmentCode) {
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

  // ── Data loading ────────────────────────────────────────────────────────────────────
  const load = React.useCallback(async (signal?: AbortSignal) => {
    if (!scopeInfo) return;
    setLoading(true);
    setError(null);
    try {
      const data = await serviceRef.current.getProjectsByScope(currentUserEmail, scopeInfo, signal);
      if (signal?.aborted) return;
      setProjects(data);
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      logger.error("Load projects error:", err);
      setError(err?.message ?? "Tải danh sách dự án thất bại.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [scopeInfo, currentUserEmail]);

  React.useEffect(() => {
    if (!roleResolved || !scopeInfo) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [roleResolved, scopeInfo, load]);

  // ── Load worklog project IDs ──────────────────────────────────────────────
  const loadWorklogProjectIds = React.useCallback(async (signal?: AbortSignal) => {
    if (!scopeInfo || !roleResolved) return;
    
    const cacheKey = buildWorklogCacheKey(
      timeFilterMode, currentWeek, currentYear, currentMonth, currentQuarter, 
      scopeInfo.role, currentUserEmail, scopeInfo.departmentCode || ""
    );
    
    const cached = worklogCacheRef.current.get(cacheKey);
    if (cached && (Date.now() - cached.ts < WORKLOG_CACHE_TTL_MS)) {
      setWorklogProjectIds(cached.ids);
      setProjectLatestWorklogMap(cached.latestMap);
      return;
    }

    setWorklogLoading(true);
    setWorklogProjectIds(null);
    try {
      const repo = worklogRepoRef.current;
      let worklogs: IWorklog[];

      // Helper: load worklogs for a single week with scope
      const loadByWeek = async (w: number, y: number): Promise<IWorklog[]> => {
        if (scopeInfo.role === TSSRole.Manager) {
          return repo.getByWeek(w, y, signal);
        }
        if (scopeInfo.role === TSSRole.UnitManager && deptEmails.length > 0) {
          return repo.getByWeekForEmails(w, y, deptEmails, signal);
        }
        return repo.getByWeekForEmployee(w, y, currentUserEmail, signal);
      };

      if (timeFilterMode === "week") {
        worklogs = await loadByWeek(currentWeek, currentYear);
      } else if (timeFilterMode === "year") {
        // Trong chế độ "Năm", ta tải worklog của tuần thực tế hiện tại để biết dự án nào có cập nhật tuần này
        const now = new Date();
        const realWeek = getISOWeekNumber(now);
        const realYear = now.getFullYear();
        worklogs = await loadByWeek(realWeek, realYear);
      } else {
        // timeFilterMode === "month" or "quarter"
        // Dùng getByWeekRange thay vì getByYear để giảm tải tối đa số lượng Worklog tải về
        let startWeek = 1;
        let endWeek = 53;
        
        if (timeFilterMode === "month") {
           const startD = new Date(currentYear, currentMonth - 1, 1);
           const endD = new Date(currentYear, currentMonth, 0);
           startWeek = getISOWeekNumber(startD);
           endWeek = getISOWeekNumber(endD);
        } else if (timeFilterMode === "quarter") {
           const startMonth = (currentQuarter - 1) * 3;
           const startD = new Date(currentYear, startMonth, 1);
           const endD = new Date(currentYear, startMonth + 3, 0);
           startWeek = getISOWeekNumber(startD);
           endWeek = getISOWeekNumber(endD);
        }

        // Handle edge cases where endWeek < startWeek (e.g. end of year spans to week 1 of next year)
        if (endWeek < startWeek) {
           endWeek = 53; 
        }

        const loadByWeekRange = async (sW: number, eW: number, y: number): Promise<IWorklog[]> => {
          if (scopeInfo.role === TSSRole.Manager) {
            return repo.getByWeekRange(sW, eW, y, signal);
          }
          if (scopeInfo.role === TSSRole.UnitManager && deptEmails.length > 0) {
            return repo.getByWeekRangeForEmails(sW, eW, y, deptEmails, signal);
          }
          return repo.getByWeekRangeForEmployee(sW, eW, y, currentUserEmail, signal);
        };

        const allWorklogs = await loadByWeekRange(startWeek, endWeek, currentYear);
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
      const latestMap: Record<number, string> = {};
      worklogs.forEach((w) => {
        if (w.projectId) {
          ids.add(w.projectId);
          const currentLatest = latestMap[w.projectId];
          if (!currentLatest || new Date(w.modifiedAt) > new Date(currentLatest)) {
            latestMap[w.projectId] = w.modifiedAt;
          }
        }
      });

      if (signal?.aborted) return;

      // Store in cache (evict oldest entry when full)
      if (worklogCacheRef.current.size >= WORKLOG_CACHE_MAX_SIZE) {
        const oldestKey = worklogCacheRef.current.keys().next().value;
        if (oldestKey !== undefined) worklogCacheRef.current.delete(oldestKey);
      }
      worklogCacheRef.current.set(cacheKey, { ids, latestMap, ts: Date.now() });

      setWorklogProjectIds(ids);
      setProjectLatestWorklogMap(latestMap);
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      logger.error("loadWorklogProjectIds failed:", err);
      setWorklogProjectIds(new Set());
      setProjectLatestWorklogMap({});
    } finally {
      if (!signal?.aborted) setWorklogLoading(false);
    }
  }, [scopeInfo, roleResolved, currentUserEmail, deptEmails, timeFilterMode, currentWeek, currentYear, currentMonth, currentQuarter]);

  React.useEffect(() => {
    if (!roleResolved || !scopeInfo) return;
    const controller = new AbortController();
    void loadWorklogProjectIds(controller.signal);
    return () => controller.abort();
  }, [roleResolved, scopeInfo, loadWorklogProjectIds]);

  // ── Filtered ───────────────────────────────────────────────────────────────
  const filteredProjects = React.useMemo(() => {
    let list = projects;

    // "Năm" = hiển thị tất cả dự án (không lọc theo thời gian)
    // "Quý / Tháng / Tuần" = chỉ hiển thị dự án có nhật ký trong kỳ đó
    if (timeFilterMode !== "year") {
      list = list.filter((p) => worklogProjectIds?.has(p.id) ?? false);
    }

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
  }, [projects, searchTerm, worklogProjectIds, timeFilterMode]);

  // ── Computed permissions ───────────────────────────────────────────────────
  const isManager = scopeInfo?.role === TSSRole.Manager;
  const isUnitManager = scopeInfo?.role === TSSRole.UnitManager;
  const canCreate = isManager || isUnitManager;

  // Pre-compute edit/delete permissions for all loaded projects
  const [editableMap, setEditableMap] = React.useState<Record<number, boolean>>({});
  const [deletableMap, setDeletableMap] = React.useState<Record<number, boolean>>({});

  React.useEffect(() => {
    if (!scopeInfo || projects.length === 0) return;
    let cancelled = false;

    const resolveAll = () => {
      const editMap: Record<number, boolean> = {};
      const deleteMap: Record<number, boolean> = {};
      projects.forEach((project) => {
        editMap[project.id] = serviceRef.current.canEdit(
          scopeInfo.role,
          project,
          currentUserEmail,
          deptEmails,
        );
        deleteMap[project.id] = serviceRef.current.canDelete(
          scopeInfo.role,
          project,
          currentUserEmail,
          deptEmails,
        );
      });
      if (!cancelled) {
        setEditableMap(editMap);
        setDeletableMap(deleteMap);
      }
    };

    resolveAll();
    return () => { cancelled = true; };
  }, [projects, scopeInfo, currentUserEmail, deptEmails]);

  const canEditProject = React.useCallback(
    (project: IProject) => editableMap[project.id] ?? false,
    [editableMap],
  );

  const canDeleteProject = React.useCallback(
    (project: IProject) => deletableMap[project.id] ?? false,
    [deletableMap],
  );

  // ── CRUD handlers ──────────────────────────────────────────────────────────
  const handleDelete = React.useCallback(
    async (id: number) => {
      const result = await safeAction(
        () => serviceRef.current.delete(id, currentUserEmail),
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
    [load, toast, currentUserEmail],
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
    projectLatestWorklogMap,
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
    canDeleteProject,
    handleDelete,
    updateProjectInList,
    worklogRepo: worklogRepoRef.current,
    deptEmails,
  };
};

export type UseProjectListVMReturn = ReturnType<typeof useProjectListVM>;
