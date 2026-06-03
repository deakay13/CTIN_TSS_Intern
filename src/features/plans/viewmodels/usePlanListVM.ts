import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IPlan } from "../models/IPlan";
import PlanRepository from "../repositories/PlanRepository";
import PlanService from "../services/PlanService";
import { CategoryRepository, type ICategory } from "@features/categories";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import { safeAction, removeVietnameseTones, createLogger } from "@core/helper";
import { useToast } from "@core/ui";

const logger = createLogger("PlanListVM");

export const usePlanListVM = (
  context: WebPartContext,
  currentUserEmail: string
) => {
  const repoRef = React.useRef(new PlanRepository(context));
  const serviceRef = React.useRef(new PlanService(repoRef.current));
  const catRepoRef = React.useRef(new CategoryRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const toast = useToast();

  const [plans, setPlans] = React.useState<IPlan[]>([]);
  const [categories, setCategories] = React.useState<ICategory[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [categoryWarning, setCategoryWarning] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [roleResolved, setRoleResolved] = React.useState(false);
  const [isEmployee, setIsEmployee] = React.useState(false);
  const [categoryMetaLoaded, setCategoryMetaLoaded] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;

    const resolveRole = async () => {
      if (!currentUserEmail) {
        if (!cancelled) {
          setIsEmployee(false);
          setRoleResolved(true);
          setLoading(false);
        }
        return;
      }

      try {
        const memberOfCenter = await deptRepoRef.current.isMemberOfCenter(currentUserEmail.toLowerCase());
        if (!cancelled) {
          setIsEmployee(memberOfCenter);
          setRoleResolved(true);
        }
      } catch (err) {
        logger.error("Failed to resolve plan access role:", err);
        if (!cancelled) {
          setError("Không thể xác thực quyền truy cập module Kế hoạch.");
          setIsEmployee(false);
          setRoleResolved(true);
          setLoading(false);
        }
      }
    };

    void resolveRole();
    return () => {
      cancelled = true;
    };
  }, [currentUserEmail]);

  const load = React.useCallback(async () => {
    if (!currentUserEmail || !isEmployee) {
      setPlans([]);
      setCategories([]);
      setCategoryWarning(null);
      setCategoryMetaLoaded(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setCategoryWarning(null);

    const result = await safeAction(
      () => serviceRef.current.getByCreator(currentUserEmail),
      "Tải danh sách kế hoạch"
    );
    const catResult = await safeAction(
      () => catRepoRef.current.getAll(),
      "Tải danh mục"
    );

    if (!result.success) {
      setError(result.error);
    } else {
      setPlans(result.data);
    }

    if (catResult.success) {
      setCategories(catResult.data);
      setCategoryMetaLoaded(true);
    } else {
      setCategories([]);
      setCategoryMetaLoaded(false);
      setCategoryWarning(
        "Không thể tải metadata kết quả dự án của kế hoạch. Một số cảnh báo hiển thị có thể chưa chính xác.",
      );
    }

    setLoading(false);
  }, [currentUserEmail, isEmployee]);

  React.useEffect(() => {
    if (!roleResolved) return;
    if (!isEmployee) {
      setPlans([]);
      setCategories([]);
      setCategoryWarning(null);
      setCategoryMetaLoaded(false);
      setLoading(false);
      return;
    }
    void load();
  }, [roleResolved, isEmployee, load]);

  const filteredPlans = React.useMemo(() => {
    if (!searchTerm.trim()) return plans;
    const q = removeVietnameseTones(searchTerm.trim().toLowerCase());
    return plans.filter(
      (p) =>
        removeVietnameseTones(p.title.toLowerCase()).includes(q) ||
        removeVietnameseTones((p.content || "").toLowerCase()).includes(q)
    );
  }, [plans, searchTerm]);

  const handleDelete = React.useCallback(
    async (id: number) => {
      const result = await safeAction(
        () => serviceRef.current.delete(id, currentUserEmail),
        "Xóa kế hoạch"
      );
      if (!result.success) {
        toast.error(result.error, { title: "Xóa thất bại" });
        return false;
      }
      toast.success("Đã xóa kế hoạch.");
      await load();
      return true;
    },
    [currentUserEmail, load, toast]
  );

  return {
    plans,
    categories,
    categoryWarning,
    categoryMetaLoaded,
    filteredPlans,
    loading,
    error,
    reload: load,
    searchTerm,
    setSearchTerm,
    handleDelete,
    roleResolved,
    isEmployee,
    canView: roleResolved && isEmployee,
    service: serviceRef.current,
    repo: repoRef.current,
  };
};

export type UsePlanListVMReturn = ReturnType<typeof usePlanListVM>;
