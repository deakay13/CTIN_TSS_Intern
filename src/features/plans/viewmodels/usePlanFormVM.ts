import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IPlan, IPlanInput, ActivityType } from "../models/IPlan";
import PlanRepository from "../repositories/PlanRepository";
import PlanService from "../services/PlanService";
import { CategoryRepository } from "@features/categories";
import { isCategoryGroup } from "@features/categories/config/constants";
import { safeAction, createLogger, convertToVietnameseFormat, scrollToFirstError } from "@core/helper";
import { useToast } from "@core/ui";
import { PLAN_CAT_GROUPS } from "../config/constants";

const logger = createLogger("PlanFormVM");

interface IFormState {
  title: string;
  content: string;
  activityType: ActivityType;
  categoryId?: number;
  phaseId?: number;
  statusId?: number;
  endDate?: string;
}

const INITIAL_FORM: IFormState = {
  title: "",
  content: "",
  activityType: "" as ActivityType,
};

export const usePlanFormVM = (
  context: WebPartContext,
  planId?: number
) => {
  const repoRef = React.useRef(new PlanRepository(context));
  const serviceRef = React.useRef(new PlanService(repoRef.current));
  const catRepoRef = React.useRef(new CategoryRepository(context));
  const toast = useToast();

  const [form, setFormState] = React.useState<IFormState>(INITIAL_FORM);
  const [loading, setLoading] = React.useState(!!planId);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const originalFormRef = React.useRef<IFormState | null>(null);

  const [categoryOptions, setCategoryOptions] = React.useState<{ id: number; title: string }[]>([]);
  const [phaseOptions, setPhaseOptions] = React.useState<{ id: number; title: string }[]>([]);
  const [statusOptions, setStatusOptions] = React.useState<{ id: number; title: string }[]>([]);

  const setField = React.useCallback(
    <K extends keyof IFormState>(key: K, value: IFormState[K]) => {
      setErrors((errs) => ({ ...errs, [key]: "" }));
      setFormState((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  React.useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);

        const allCats = await catRepoRef.current.getAll();
        const categoryCats = allCats.filter((c) => isCategoryGroup(c.group, PLAN_CAT_GROUPS.CATEGORY));
        const phaseCats = allCats.filter((c) => isCategoryGroup(c.group, PLAN_CAT_GROUPS.PHASE));
        const statusCats = allCats.filter((c) => isCategoryGroup(c.group, PLAN_CAT_GROUPS.STATUS));

        setCategoryOptions(
          categoryCats.map((c) => ({ id: c.id, title: c.title }))
        );
        setPhaseOptions(
          phaseCats.map((c) => ({ id: c.id, title: c.title }))
        );
        setStatusOptions(
          statusCats.map((c) => ({ id: c.id, title: c.title }))
        );

        if (planId) {
          const actorEmail = context.pageContext.user?.email || "";
          const existing = await serviceRef.current.getById(planId, actorEmail);
          if (existing) {
            setFormState({
              title: existing.title,
              content: existing.content || "",
              activityType: existing.activityType,
              categoryId: existing.categoryId,
              phaseId: existing.phaseId,
              statusId: existing.statusId,
              endDate: existing.endDate ? convertToVietnameseFormat(existing.endDate) : undefined,
            });
            originalFormRef.current = {
              title: existing.title,
              content: existing.content || "",
              activityType: existing.activityType,
              categoryId: existing.categoryId,
              phaseId: existing.phaseId,
              statusId: existing.statusId,
              endDate: existing.endDate ? convertToVietnameseFormat(existing.endDate) : undefined,
            };
          } else {
            setError("Không tìm thấy kế hoạch.");
          }
        } else {
          const defaultPhaseId = phaseCats.find((c) => c.isStart)?.id ?? phaseCats[0]?.id;
          const defaultStatusId = statusCats.find((c) => c.isStart)?.id ?? statusCats[0]?.id;

          const initialForm = {
            ...INITIAL_FORM,
            phaseId: defaultPhaseId,
            statusId: defaultStatusId,
          };
          setFormState(initialForm);
          originalFormRef.current = initialForm;
        }
      } catch (err) {
        logger.error("Init failed:", err);
        setError("Lỗi khi tải dữ liệu.");
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [planId]);

  const handleSubmit = React.useCallback(async (): Promise<IPlan | null> => {
    setSaving(true);
    setError(null);

    const newErrors: Record<string, string> = {};
    if (!form.title?.trim()) newErrors.title = "Tiêu đề là bắt buộc.";
    if (!form.activityType) newErrors.activityType = "Loại hoạt động là bắt buộc.";
    if (!form.content?.trim()) newErrors.content = "Nội dung là bắt buộc.";
    if (!form.categoryId) newErrors.categoryId = "Công nghệ là bắt buộc.";
    if (!form.phaseId) newErrors.phaseId = "Giai đoạn là bắt buộc.";
    if (!form.statusId) newErrors.statusId = "Kết quả dự án là bắt buộc.";
    if (!form.endDate?.trim()) newErrors.endDate = "Ngày kết thúc là bắt buộc.";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      scrollToFirstError(newErrors);
      setSaving(false);
      return null;
    }

    const payload: IPlanInput = {
      title: form.title.trim(),
      content: form.content.trim(),
      activityType: form.activityType,
      categoryId: form.categoryId,
      phaseId: form.phaseId,
      statusId: form.statusId,
      endDate: form.endDate,
    };

    const result = await safeAction(
      () =>
        planId
          ? serviceRef.current.update(planId, payload, context.pageContext.user?.email || "")
          : serviceRef.current.create(payload),
      planId ? "Chỉnh sửa kế hoạch" : "Tạo kế hoạch"
    );

    setSaving(false);

    if (!result.success) {
      setError(result.error);
      toast.error(result.error);
      return null;
    }

    toast.success(planId ? "Đã chỉnh sửa kế hoạch." : "Đã tạo kế hoạch mới.");
    return result.data;
  }, [form, planId, toast]);

  return {
    form, setField,
    loading, saving, error, errors,
    categoryOptions, phaseOptions, statusOptions,
    handleSubmit,
    originalForm: originalFormRef.current,
  };
};
