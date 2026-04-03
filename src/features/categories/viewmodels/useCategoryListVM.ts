import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICategory } from "../models/ICategory";
import CategoryRepository from "../repositories/CategoryRepository";
import CategoryService from "../services/CategoryService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { DEFAULT_GROUP } from "../config/constants";
import { safeAction, removeVietnameseTones, createLogger } from "@core/helper";
import { useToast } from "@core/ui";

import ProjectRepository from "@features/projects/repositories/ProjectRepository";
import WorklogRepository from "@features/reports/repositories/WorklogRepository";
import PlanRepository from "@features/reports/repositories/PlanRepository";

const logger = createLogger("CategoryListVM");

export const useCategoryListVM = (
  context: WebPartContext,
  currentUserEmail: string,
) => {
  const repoRef = React.useRef(new CategoryRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const projectRepoRef = React.useRef(new ProjectRepository(context));
  const worklogRepoRef = React.useRef(new WorklogRepository(context));
  const planRepoRef = React.useRef(new PlanRepository(context));

  const serviceRef = React.useRef(
    new CategoryService(
      repoRef.current,
      deptRepoRef.current,
      projectRepoRef.current,
      worklogRepoRef.current,
      planRepoRef.current
    ),
  );

  const toast = useToast();

  // ── State ──────────────────────────────────────────────────────────────────
  const [categories, setCategories] = React.useState<ICategory[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedGroup, setSelectedGroup] = React.useState<string>(DEFAULT_GROUP);
  const [searchTerm, setSearchTerm] = React.useState("");

  const [isManager, setIsManager] = React.useState(false);
  const [isUnitManager, setIsUnitManager] = React.useState(false);
  const [roleResolved, setRoleResolved] = React.useState(false);

  // ── Role detection ─────────────────────────────────────────────────────────
  React.useEffect(() => {
    if (!currentUserEmail) return;
    void serviceRef.current
      .getUserRole(currentUserEmail.toLowerCase())
      .then((role) => {
        setIsManager(role === SRMRole.Manager);
        setIsUnitManager(role === SRMRole.UnitManager);
        setRoleResolved(true);
        logger.table({ email: currentUserEmail, role });
      })
      .catch((err) => {
        logger.error("Role detection failed:", err);
        setRoleResolved(true);
      });
  }, [currentUserEmail]);

  // ── Data loading ───────────────────────────────────────────────────────────
  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await safeAction(
      () => serviceRef.current.getAll(),
      "Tải danh mục",
    );
    if (!result.success) {
      setError(result.error);
    } else {
      setCategories(result.data);
    }
    setLoading(false);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  // ── Filtered items ─────────────────────────────────────────────────────────
  const groupedItems = React.useMemo(() => {
    let items = categories;
    const term = searchTerm.trim();
    if (term) {
      const q = removeVietnameseTones(term.toLowerCase());
      return items.filter(
        (c) =>
          removeVietnameseTones(c.title.toLowerCase()).includes(q) ||
          removeVietnameseTones(c.description.toLowerCase()).includes(q)
      );
    }
    return items.filter((c) => c.group === selectedGroup);
  }, [categories, selectedGroup, searchTerm]);

  // ── CRUD handlers (Manager only) ───────────────────────────────────────────
  const handleCreate = React.useCallback(
    async (payload: { title: string; description: string; group: string }) => {
      if (!isManager) throw new Error("Chỉ Manager mới có quyền tạo danh mục.");
      const result = await safeAction(
        () => serviceRef.current.create(payload),
        "Tạo danh mục",
      );
      if (!result.success) throw new Error(result.error);
      toast.success("Tạo danh mục thành công!");
      await load();
      return result.data;
    },
    [load, toast, isManager],
  );

  const handleUpdate = React.useCallback(
    async (
      id: number,
      payload: { title: string; description: string; group: string },
    ) => {
      if (!isManager) throw new Error("Chỉ Manager mới có quyền sửa danh mục.");
      const result = await safeAction(
        () => serviceRef.current.update(id, payload),
        "Cập nhật danh mục",
      );
      if (!result.success) throw new Error(result.error);
      toast.success("Cập nhật danh mục thành công!");
      await load();
      return result.data;
    },
    [load, toast, isManager],
  );

  const handleDelete = React.useCallback(
    async (id: number) => {
      if (!isManager) {
        toast.error("Chỉ Manager mới có quyền xóa danh mục.");
        return false;
      }
      const result = await safeAction(
        () => serviceRef.current.delete(id),
        "Xóa danh mục",
      );
      if (!result.success) {
        toast.error(result.error, { title: "Xóa thất bại" });
        return false;
      }
      toast.success("Đã xóa danh mục.");
      await load();
      return true;
    },
    [load, toast, isManager],
  );

  return {
    categories,
    groupedItems,
    loading,
    error,
    reload: load,

    selectedGroup,
    setSelectedGroup,
    searchTerm,
    setSearchTerm,

    isManager,
    isUnitManager,
    canView: isManager || isUnitManager,
    roleResolved,
    service: serviceRef.current,

    handleCreate,
    handleUpdate,
    handleDelete,
  };
};

export type UseCategoryListVMReturn = ReturnType<typeof useCategoryListVM>;
