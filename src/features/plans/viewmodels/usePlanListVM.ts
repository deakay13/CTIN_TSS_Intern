import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IPlan } from "../models/IPlan";
import PlanRepository from "../repositories/PlanRepository";
import PlanService from "../services/PlanService";
import { CategoryRepository, type ICategory } from "@features/categories";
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
  const toast = useToast();

  const [plans, setPlans] = React.useState<IPlan[]>([]);
  const [categories, setCategories] = React.useState<ICategory[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");

  const load = React.useCallback(async () => {
    if (!currentUserEmail) return;
    setLoading(true);
    setError(null);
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
    }

    setLoading(false);
  }, [currentUserEmail]);

  React.useEffect(() => {
    void load();
  }, [load]);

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
        () => serviceRef.current.delete(id),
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
    [load, toast]
  );

  return {
    plans,
    categories,
    filteredPlans,
    loading,
    error,
    reload: load,
    searchTerm,
    setSearchTerm,
    handleDelete,
    service: serviceRef.current,
    repo: repoRef.current,
  };
};

export type UsePlanListVMReturn = ReturnType<typeof usePlanListVM>;
