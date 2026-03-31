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

const logger = createLogger("ProjectListVM");

export const useProjectListVM = (
  context: WebPartContext,
  currentUserEmail: string,
) => {
  const repoRef = React.useRef(new ProjectRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const syncRepoRef = React.useRef(new SyncRepository(context));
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
      // Background enrich (không block rendering)
      repoRef.current.enrichProjects(result.data, syncRepoRef.current)
        .then((enriched) => {
          setProjects(enriched);
        })
        .catch((err) => {
          logger.error("enrichProjects error:", err);
        });
    }
    setLoading(false);
  }, [scopeInfo, currentUserEmail]);

  React.useEffect(() => {
    if (roleResolved && scopeInfo) load();
  }, [roleResolved, scopeInfo, load]);

  // ── Filtered ───────────────────────────────────────────────────────────────
  const filteredProjects = React.useMemo(() => {
    if (!searchTerm.trim()) return projects;
    const q = removeVietnameseTones(searchTerm.trim().toLowerCase());
    return projects.filter(
      (p) =>
        removeVietnameseTones(p.title.toLowerCase()).includes(q) ||
        removeVietnameseTones(p.customer.toLowerCase()).includes(q) ||
        (p.internalCode && removeVietnameseTones(p.internalCode.toLowerCase()).includes(q)) ||
        (p.am && p.am.toLowerCase().includes(q)),
    );
  }, [projects, searchTerm]);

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
  };
};

export type UseProjectListVMReturn = ReturnType<typeof useProjectListVM>;
