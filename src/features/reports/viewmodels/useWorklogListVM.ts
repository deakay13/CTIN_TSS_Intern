import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IWorklog } from "../models/IWorklog";
import type { ActivityType } from "../models/IWorklog";
import WorklogRepository from "../repositories/WorklogRepository";
import PlanRepository from "../repositories/PlanRepository";
import WeeklyReportRepository from "../repositories/WeeklyReportRepository";
import WorklogService from "../services/WorklogService";
import type { IWorklogScopeInfo, WorklogScope } from "../services/WorklogService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import ProjectRepository from "@features/projects/repositories/ProjectRepository";
import type { IProject } from "@features/projects/models/IProject";
import { getCurrentWeek } from "../services/WeekHelper";
import { safeAction, removeVietnameseTones, createLogger } from "@core/helper";
import { useToast } from "@core/ui";

export interface IMyProjectStatus {
  project: IProject;
  hasWorklogThisWeek: boolean;
}

const logger = createLogger("WorklogListVM");

export const useWorklogListVM = (
  context: WebPartContext,
  currentUserEmail: string,
) => {
  const worklogRepoRef = React.useRef(new WorklogRepository(context));
  const planRepoRef = React.useRef(new PlanRepository(context));
  const reportRepoRef = React.useRef(new WeeklyReportRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const projectRepoRef = React.useRef(new ProjectRepository(context));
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
  const [activeTypeTab, setActiveTypeTab] = React.useState<ActivityType | "All">("All");
  const [viewScope, setViewScope] = React.useState<WorklogScope>("own");

  const [scopeInfo, setScopeInfo] = React.useState<IWorklogScopeInfo | null>(null);
  const [roleResolved, setRoleResolved] = React.useState(false);
  const [isMember, setIsMember] = React.useState(false);
  const [myProjectStatuses, setMyProjectStatuses] = React.useState<IMyProjectStatus[]>([]);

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
        setViewScope(info.scope);
        setRoleResolved(true);
        logger.log("Scope resolved:", info, "isMember:", memberOfCenter);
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

    const overrideScope: IWorklogScopeInfo = { ...scopeInfo, scope: viewScope };

    const result = await safeAction(
      () =>
        serviceRef.current.getWorklogsByWeek(
          currentWeek,
          currentYear,
          currentUserEmail,
          overrideScope,
        ),
      "Tải nhật ký công việc",
    );
    if (!result.success) {
      setError(result.error);
    } else {
      setWorklogs(result.data);
    }
    setLoading(false);
  }, [scopeInfo, currentWeek, currentYear, currentUserEmail, viewScope]);

  React.useEffect(() => {
    if (roleResolved && scopeInfo) load();
  }, [roleResolved, scopeInfo, load]);

  // ── My Projects (chỉ load khi là Employee) ─────────────────────────────────
  React.useEffect(() => {
    if (!roleResolved || !scopeInfo) return;
    if (scopeInfo.role !== SRMRole.Employee) return;
    if (!currentUserEmail) return;

    const normalizedEmail = currentUserEmail.toLowerCase();
    void projectRepoRef.current.getAll().then((allProjects) => {
      const mine = allProjects.filter(
        (p) =>
          !p.isDeleted &&
          ((p.leaderEmail && p.leaderEmail.toLowerCase() === normalizedEmail) ||
            p.memberEmails.some((e) => e.toLowerCase() === normalizedEmail)),
      );

      setMyProjectStatuses((prev) => {
        // Giữ lại trạng thái hasWorklogThisWeek nếu đã load worklogs
        return mine.map((project) => {
          const existing = prev.find((s) => s.project.id === project.id);
          return { project, hasWorklogThisWeek: existing?.hasWorklogThisWeek ?? false };
        });
      });
    });
  }, [roleResolved, scopeInfo, currentUserEmail]);

  // ── Sync myProjectStatuses khi worklogs thay đổi ─────────────────────────
  React.useEffect(() => {
    if (myProjectStatuses.length === 0) return;
    const reportedProjectIds = new Set(
      worklogs
        .filter((w) => w.activityType === "Project" && w.projectId)
        .map((w) => w.projectId as number),
    );
    setMyProjectStatuses((prev) =>
      prev.map((s) => ({
        ...s,
        hasWorklogThisWeek: reportedProjectIds.has(s.project.id),
      })),
    );
  }, [worklogs]);

  // ── Filtered ───────────────────────────────────────────────────────────────
  const filteredWorklogs = React.useMemo(() => {
    let list = worklogs;

    if (activeTypeTab !== "All") {
      list = list.filter((w) => w.activityType === activeTypeTab);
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
  }, [worklogs, activeTypeTab, searchTerm]);

  // ── Permissions ────────────────────────────────────────────────────────────
  const isManager = scopeInfo?.role === SRMRole.Manager;
  const isUnitManager = scopeInfo?.role === SRMRole.UnitManager;
  const isEmployee = scopeInfo?.role === SRMRole.Employee;
  
  // Pure TVGP Managers do not need the "Phòng" tab. Dual-role Managers do.
  const canViewDepartment =
    isUnitManager ||
    (isManager &&
      !!scopeInfo?.departmentCode &&
      scopeInfo.departmentCode.toUpperCase() !== "TVGP");
      
  const canViewCenter = isManager;

  // Business rule: Manager/UnitManager chỉ được XEM worklog.
  // Chỉ Employee mới được thêm/sửa/xóa worklog.
  const canEditWorklog = React.useCallback(
    (worklog: IWorklog) =>
      isEmployee &&
      worklog.employeeEmail.toLowerCase() === currentUserEmail.toLowerCase(),
    [currentUserEmail, isEmployee],
  );

  // ── CRUD handlers ──────────────────────────────────────────────────────────
  const handleDelete = React.useCallback(
    async (id: number) => {
      const result = await safeAction(
        () => serviceRef.current.delete(id, currentUserEmail),
        "Xóa nhật ký",
      );
      if (!result.success) {
        toast.error(result.error, { title: "Xóa thất bại" });
        return false;
      }
      toast.success("Đã xóa nhật ký công việc.");
      await load();
      return true;
    },
    [load, toast, currentUserEmail],
  );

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
    setCurrentWeek,
    setCurrentYear,

    activeTypeTab,
    setActiveTypeTab,

    viewScope,
    setViewScope,

    scopeInfo,
    isManager,
    isUnitManager,
    isEmployee,
    canCreate: isEmployee && isMember,
    canView: roleResolved && (isManager || isUnitManager || isMember),
    canViewDepartment,
    canViewCenter,
    canEditWorklog,
    roleResolved,
    service: serviceRef.current,
    myProjectStatuses,

    handleDelete,
  };
};

export type UseWorklogListVMReturn = ReturnType<typeof useWorklogListVM>;
