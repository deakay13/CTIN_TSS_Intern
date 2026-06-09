import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IWorklog, IWorklogInput, ActivityType } from "../models/IWorklog";
import type { IPlan } from "@features/plans";
import { PlanRepository } from "@features/plans";
import WorklogRepository from "../repositories/WorklogRepository";
import WeeklyReportRepository from "../repositories/WeeklyReportRepository";
import WorklogService from "../services/WorklogService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { ProjectRepository, type IProject } from "@features/projects";
import { CategoryRepository } from "@features/categories";
import { getCurrentWeek } from "../services/WeekHelper";
import { isWorklogCategoryGroup } from "../config/constants";
import {
  safeAction,
  createLogger,
  EFFORT_DAY_MIN,
  EFFORT_DAY_MAX,
  EFFORT_DAY_STEP,
  formatEffortWithDayUnit,
  scrollToFirstError,
} from "@core/helper";
import { useToast } from "@core/ui";

const logger = createLogger("WorklogFormVM");

interface IFormState {
  week: number;
  year: number;
  activityType: ActivityType;
  projectId?: number;
  planId?: number;
  categoryIds: number[];
  phaseId?: number;
  currentProgress: string;
  statusId?: number;
  scopeIds: number[];
  endDate?: string;
  effort: number;
  description: string;
  nextPlan: string;
  risk: string;
  recommendation: string;
}

const INITIAL_FORM: IFormState = {
  week: getCurrentWeek().week,
  year: getCurrentWeek().year,
  activityType: "" as ActivityType,
  effort: 1,
  categoryIds: [],
  scopeIds: [],
  currentProgress: "",
  description: "",
  nextPlan: "",
  risk: "",
  recommendation: "",
};

interface IWorklogFormPrefill {
  preselectedProjectId?: number;
  preselectedPlanId?: number;
  preselectedActivityType?: ActivityType;
  preselectedWeek?: number;
  preselectedYear?: number;
}

export const useWorklogFormVM = (
  context: WebPartContext,
  worklogId?: number,
  prefill?: IWorklogFormPrefill,
  isActiveParam: boolean = true,
) => {
  const { preselectedProjectId, preselectedPlanId, preselectedActivityType, preselectedWeek, preselectedYear } = prefill ?? {};
  const worklogRepo = React.useRef(new WorklogRepository(context));
  const planRepo = React.useRef(new PlanRepository(context));
  const reportRepo = React.useRef(new WeeklyReportRepository(context));
  const deptRepo = React.useRef(new DepartmentRepository(context));
  const projectRepo = React.useRef(new ProjectRepository(context));
  const catRepo = React.useRef(new CategoryRepository(context));
  const service = React.useRef(
    new WorklogService(worklogRepo.current, planRepo.current, reportRepo.current, deptRepo.current),
  );
  const existingWorklogRef = React.useRef<IWorklog | null>(null);

  const toast = useToast();

  const [form, setForm] = React.useState<IFormState>(() => ({
    ...INITIAL_FORM,
    week: preselectedWeek ?? INITIAL_FORM.week,
    year: preselectedYear ?? INITIAL_FORM.year,
  }));
  const [currentWorklogId, setCurrentWorklogId] = React.useState<number | undefined>(worklogId);
  const originalFormRef = React.useRef<IFormState | null>(null);
  const [loading, setLoading] = React.useState(!!worklogId);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Sync prop to state
  React.useEffect(() => {
    setCurrentWorklogId(worklogId);
  }, [worklogId]);

  // Capture initial baseline for unsaved changes guard in Create mode
  React.useEffect(() => {
    if (!loading && originalFormRef.current === null) {
      originalFormRef.current = form;
    }
  }, [loading, form]);

  const [errors, setErrors] = React.useState<Record<string, string>>({});

  // Lookup data
  const [projects, setProjects] = React.useState<IProject[]>([]);
  const [plans, setPlans] = React.useState<IPlan[]>([]);
  const [categoryOptions, setCategoryOptions] = React.useState<{ id: number; title: string }[]>([]);
  const [phaseOptions, setPhaseOptions] = React.useState<{ id: number; title: string }[]>([]);
  const [statusOptions, setStatusOptions] = React.useState<{ id: number; title: string }[]>([]);
  const [scopeOptions, setScopeOptions] = React.useState<{ id: number; title: string; description?: string }[]>([]);

  const availablePlans = React.useMemo(() => {
    if (!form.activityType || form.activityType === "Project") {
      return plans;
    }

    return plans.filter(
      (plan) => plan.activityType === form.activityType || plan.id === form.planId,
    );
  }, [plans, form.activityType, form.planId]);

  const setField = React.useCallback(
    <K extends keyof IFormState>(key: K, value: IFormState[K]) => {
      setErrors((errs) => ({ ...errs, [key]: "" }));
      setForm((prev) => {
        const next = { ...prev, [key]: value };
        
        // Auto-fill logic (FR-11)
        if (key === "projectId") {
          if (value) {
            const project = projects.find(p => p.id === value);
            if (project) {
              next.phaseId = project.milestoneId;
              next.currentProgress = project.currentProgress || "";
              next.statusId = project.statusId;
              next.categoryIds = project.technologyIds || [];
              next.scopeIds = []; // reset scope when project changes
            }
          } else {
            next.phaseId = undefined;
            next.currentProgress = "";
            next.statusId = undefined;
            next.categoryIds = [];
            next.scopeIds = [];
          }
        } else if (key === "planId") {
          if (value) {
            const plan = plans.find(p => p.id === value);
            if (plan) {
              next.categoryIds = plan.categoryId ? [plan.categoryId] : [];
              next.phaseId = plan.phaseId;
              next.statusId = plan.statusId;
              next.endDate = plan.endDate;
            }
          } else {
            next.categoryIds = [];
            next.phaseId = undefined;
            next.statusId = undefined;
            next.endDate = undefined;
          }
        } else if (key === "activityType") {
          // Reset project/plan and dependent fields when changing activity type
          next.projectId = undefined;
          next.planId = undefined;
          next.categoryIds = [];
          next.phaseId = undefined;
          next.currentProgress = "";
          next.statusId = undefined;
          next.endDate = undefined;
          next.scopeIds = [];
        }

        return next;
      });
    },
    [projects, plans],
  );

  // ── Init: load lookups + existing worklog ──────────────────────────────────
  React.useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const email = context.pageContext.user?.email || "";

        // Load projects (chỉ dự án mà user là Leader/Member) & plans in parallel
        const [allProjects, allPlans] = await Promise.all([
          projectRepo.current.getAll(),
          planRepo.current.getByCreator(email),
        ]);
        const normalizedEmail = email.toLowerCase();
        const myProjects = allProjects.filter(
          (p) =>
            (p.leaderEmail && p.leaderEmail.toLowerCase() === normalizedEmail) ||
            (p.memberEmails && p.memberEmails.some((e) => e.toLowerCase() === normalizedEmail)),
        );
        setProjects(myProjects);
        setPlans(allPlans);

        // Pre-select dự án nếu được truyền vào (từ MyProjectsPanel)
        if (preselectedProjectId && !worklogId) {
          const targetProject = myProjects.find((p) => p.id === preselectedProjectId);
          if (targetProject) {
            setForm((prev) => ({
              ...prev,
              activityType: "Project",
              projectId: targetProject.id,
              phaseId: targetProject.milestoneId,
              currentProgress: targetProject.currentProgress || "",
              statusId: targetProject.statusId,
              categoryIds: targetProject.technologyIds || [],
            }));
          }
        }

        if (!worklogId && !preselectedProjectId && preselectedActivityType) {
          setForm((prev) => ({
            ...prev,
            activityType: preselectedActivityType,
          }));
        }

        if (preselectedPlanId && !worklogId) {
          const targetPlan = allPlans.find((plan) => plan.id === preselectedPlanId);
          if (targetPlan) {
            setForm((prev) => ({
              ...prev,
              activityType: preselectedActivityType || targetPlan.activityType,
              planId: targetPlan.id,
              categoryIds: targetPlan.categoryId ? [targetPlan.categoryId] : [],
              phaseId: targetPlan.phaseId,
              statusId: targetPlan.statusId,
              endDate: targetPlan.endDate,
            }));
          }
        }

        let finishedStatusIds = new Set<number>();
        try {
          const allCats = await catRepo.current.getAll();
          finishedStatusIds = new Set(allCats.filter((c) => c.isFinish).map((c) => c.id));
          
          setCategoryOptions(
            allCats.filter((c) => isWorklogCategoryGroup(c.group, "CATEGORY")).map((c) => ({ id: c.id, title: c.title })),
          );
          setPhaseOptions(
            allCats.filter((c) => isWorklogCategoryGroup(c.group, "PHASE")).map((c) => ({ id: c.id, title: c.title })),
          );
          setStatusOptions(
            allCats.filter((c) => isWorklogCategoryGroup(c.group, "STATUS")).map((c) => ({ id: c.id, title: c.title })),
          );
          setScopeOptions(
            allCats
              .filter((c) => isWorklogCategoryGroup(c.group, "SCOPE"))
              .map((c) => ({ id: c.id, title: c.title, description: c.description })),
          );
        } catch {
          logger.warn("Could not load category options");
        }

        // If editing, load existing worklog
        let existingWorklogProjectId: number | undefined;
        let existingWorklogPlanId: number | undefined;

        if (worklogId) {
          const existing = await worklogRepo.current.getById(worklogId);
          if (existing) {
            existingWorklogProjectId = existing.projectId;
            existingWorklogPlanId = existing.planId;
            // P0 Security: Kiểm tra quyền sở hữu — chặn xem worklog người khác qua URL
            if (existing.employeeEmail.toLowerCase() !== email.toLowerCase()) {
              setError("Bạn không có quyền chỉnh sửa nhật ký này.");
              return;
            }
            let planEndDate: string | undefined;
            if (existing.planId) {
              const matchedPlan = allPlans.find((p) => p.id === existing.planId);
              planEndDate = matchedPlan?.endDate;
            }
            
            existingWorklogRef.current = existing;

            const loadedForm = {
              week: existing.week,
              year: existing.year,
              activityType: existing.activityType,
              projectId: existing.projectId,
              planId: existing.planId,
              categoryIds: existing.categoryIds || [],
              phaseId: existing.phaseId,
              currentProgress: existing.currentProgress || "",
              statusId: existing.statusId,
              endDate: planEndDate,
              effort: existing.effort,
              scopeIds: existing.scopeIds && existing.scopeIds.length > 0
                ? existing.scopeIds
                : existing.scopeId
                  ? [existing.scopeId]
                  : [],
              description: existing.description,
              nextPlan: existing.nextPlan || "",
              risk: existing.risk || "",
              recommendation: existing.recommendation || "",
            };
            setForm(loadedForm);
            originalFormRef.current = loadedForm;
          } else {
            setError("Không tìm thấy nhật ký công việc.");
          }
        } else {
          // No special init needed for new worklog
        }

        // Ẩn dự án/kế hoạch đã hoàn thành khỏi danh sách tạo Worklog mới,
        // nhưng vẫn giữ item hiện tại khi sửa Worklog cũ hoặc mở từ item đã chọn sẵn.
        setProjects((prev) => 
          prev.filter(
            (p) =>
              !finishedStatusIds.has(p.statusId) ||
              p.id === existingWorklogProjectId ||
              p.id === preselectedProjectId
          )
        );
        setPlans((prev) => 
          prev.filter(
            (p) =>
              !finishedStatusIds.has(p.statusId) ||
              p.id === existingWorklogPlanId ||
              p.id === preselectedPlanId
          )
        );

      } catch (err) {
        logger.error("Init failed:", err);
        setError("Lỗi khi tải dữ liệu.");
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [worklogId, preselectedProjectId, preselectedPlanId, preselectedActivityType]);

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = React.useCallback(async (): Promise<IWorklog | null> => {
    setSaving(true);
    setError(null);

    const existingEffortInDays = existingWorklogRef.current
      ? existingWorklogRef.current.effort
      : null;
    const allowExistingEffort =
      existingEffortInDays !== null &&
      Math.abs(form.effort - existingEffortInDays) < 0.0001;

    const reportWeek = currentWorklogId && existingWorklogRef.current
      ? existingWorklogRef.current.week
      : form.week;
    const reportYear = currentWorklogId && existingWorklogRef.current
      ? existingWorklogRef.current.year
      : form.year;
    const reportActivityType = currentWorklogId && existingWorklogRef.current
      ? existingWorklogRef.current.activityType
      : form.activityType;
    const reportProjectId = currentWorklogId && existingWorklogRef.current
      ? existingWorklogRef.current.projectId
      : form.projectId;
    const reportPlanId = currentWorklogId && existingWorklogRef.current
      ? existingWorklogRef.current.planId
      : form.planId;

    // Client-side validate (Inline)
    const newErrors: Record<string, string> = {};
    if (!reportWeek || !reportYear) newErrors.week = "Tuần là bắt buộc.";
    if (!reportActivityType) newErrors.activityType = "Loại hoạt động là bắt buộc.";
    if (reportActivityType === "Project" && !reportProjectId) newErrors.projectId = "Dự án là bắt buộc.";
    if (reportActivityType && reportActivityType !== "Project" && !reportPlanId) newErrors.planId = "Kế hoạch là bắt buộc.";
    if (!form.categoryIds || form.categoryIds.length === 0) newErrors.categoryIds = "Vui lòng chọn công nghệ.";
    if (!form.phaseId && reportActivityType) newErrors.phaseId = "Vui lòng chọn giai đoạn.";
    if (reportActivityType === "Project" && !form.currentProgress?.trim()) newErrors.currentProgress = "Vui lòng nhập tiến độ hiện tại.";
    if (!form.statusId && reportActivityType) newErrors.statusId = "Vui lòng chọn kết quả dự án.";
    if (reportActivityType === "Project" && form.scopeIds.length === 0) newErrors.scopeIds = "Vui lòng chọn phạm vi.";
    if (reportActivityType && reportActivityType !== "Project" && !form.endDate) newErrors.endDate = "Ngày kết thúc là bắt buộc.";
    if ((!form.effort || form.effort < EFFORT_DAY_MIN || form.effort > EFFORT_DAY_MAX) && !allowExistingEffort) {
      newErrors.effort = `Thời lượng phải từ ${EFFORT_DAY_MIN} đến ${EFFORT_DAY_MAX} ngày.`;
    }
    if (form.effort && form.effort % EFFORT_DAY_STEP !== 0 && !allowExistingEffort) {
      newErrors.effort = "Thời lượng phải là bội số của 0.5 ngày (ví dụ: 0.5, 1.0, 1.5...).";
    }
    if (!form.description?.trim()) newErrors.description = "Công việc thực hiện trong Tuần là bắt buộc.";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      scrollToFirstError(newErrors);
      setSaving(false);
      return null;
    }

    const payload: IWorklogInput = {
      week: reportWeek,
      year: reportYear,
      activityType: reportActivityType,
      projectId: reportActivityType === "Project" ? reportProjectId : undefined,
      planId: reportActivityType !== "Project" ? reportPlanId : undefined,
      categoryIds: form.categoryIds,
      phaseId: form.phaseId,
      currentProgress: reportActivityType === "Project" ? form.currentProgress : undefined,
      statusId: form.statusId,
      endDate: reportActivityType !== "Project" ? form.endDate : undefined,
      effort: form.effort,
      scopeIds: reportActivityType === "Project" ? form.scopeIds : undefined,
      description: form.description,
      nextPlan: form.nextPlan,
      risk: form.risk,
      recommendation: form.recommendation,
    };

    const email = context.pageContext.user?.email || "";

    const result = await safeAction(
      () =>
        currentWorklogId
          ? service.current.update(currentWorklogId, payload, email)
          : service.current.create(payload, email),
      currentWorklogId ? "Cập nhật nhật ký" : "Tạo nhật ký",
    );

    setSaving(false);

    if (!result.success) {
      setError(result.error);
      toast.error(result.error);
      return null;
    }

    toast.success(currentWorklogId ? "Đã cập nhật nhật ký." : "Đã tạo nhật ký mới.");

    // Ghi lịch sử vào dự án hoặc kế hoạch liên quan (chạy nền — không chờ)
    if (result.data) {
      const actorName = context.pageContext.user?.displayName || "Nhân viên";
      const oldW = existingWorklogRef.current;
      const fallbackText = "Trống";
      const findTitle = (
        options: { id: number; title: string }[],
        id?: number,
        fallback?: string,
      ) => {
        if (!id) return fallback || fallbackText;
        return options.find((option) => option.id === id)?.title || fallback || fallbackText;
      };
      const stringifyCategories = (ids?: number[], fallback?: string) => {
        if (!ids || ids.length === 0) return fallback || fallbackText;
        return ids.map((id) => findTitle(categoryOptions, id)).join(", ");
      };
      const stringifyScopes = (ids?: number[], fallback?: string) => {
        if (!ids || ids.length === 0) return fallback || fallbackText;
        return ids.map((id) => findTitle(scopeOptions, id)).join(", ");
      };
      const buildProjectDetails = (targetProjectId: number) => {
        if (!currentWorklogId || !oldW) {
          return `${actorName} đã ghi nhận ${formatEffortWithDayUnit(payload.effort)} làm việc: ${payload.description || "(chưa có công việc thực hiện trong tuần)"}`;
        }

        const diffs: string[] = [];
        if (oldW.projectId !== targetProjectId) {
          diffs.push(`Dự án: "${oldW.projectTitle || fallbackText}" -> "${projects.find((p) => p.id === targetProjectId)?.title || fallbackText}"`);
        }
        if (JSON.stringify(oldW.categoryIds || []) !== JSON.stringify(payload.categoryIds || [])) {
          diffs.push(`Công nghệ: ${stringifyCategories(oldW.categoryIds, oldW.categoryTitle)} -> ${stringifyCategories(payload.categoryIds)}`);
        }
        if (oldW.phaseId !== payload.phaseId) {
          diffs.push(`Giai đoạn: ${findTitle(phaseOptions, oldW.phaseId, oldW.phaseTitle)} -> ${findTitle(phaseOptions, payload.phaseId)}`);
        }
        if ((oldW.currentProgress || "") !== (payload.currentProgress || "")) {
          diffs.push(`Tiến độ hiện tại: ${oldW.currentProgress || fallbackText} -> ${payload.currentProgress || fallbackText}`);
        }
        if (oldW.statusId !== payload.statusId) {
          diffs.push(`Kết quả dự án: ${findTitle(statusOptions, oldW.statusId, oldW.statusTitle)} -> ${findTitle(statusOptions, payload.statusId)}`);
        }
        if (JSON.stringify(oldW.scopeIds || []) !== JSON.stringify(payload.scopeIds || [])) {
          diffs.push(`Phạm vi: ${stringifyScopes(oldW.scopeIds, oldW.scope)} -> ${stringifyScopes(payload.scopeIds)}`);
        }
        if (oldW.effort !== payload.effort) {
          diffs.push(`Thời lượng: ${formatEffortWithDayUnit(oldW.effort)} -> ${formatEffortWithDayUnit(payload.effort)}`);
        }
        if ((oldW.description || "") !== (payload.description || "")) {
          diffs.push(`Công việc thực hiện trong Tuần: "${oldW.description || ""}" -> "${payload.description || ""}"`);
        }
        if ((oldW.nextPlan || "") !== (payload.nextPlan || "")) {
          diffs.push(`Kế hoạch tiếp: "${oldW.nextPlan || ""}" -> "${payload.nextPlan || ""}"`);
        }
        if ((oldW.risk || "") !== (payload.risk || "")) {
          diffs.push(`Rủi ro: "${oldW.risk || ""}" -> "${payload.risk || ""}"`);
        }
        if ((oldW.recommendation || "") !== (payload.recommendation || "")) {
          diffs.push(`Đề xuất: "${oldW.recommendation || ""}" -> "${payload.recommendation || ""}"`);
        }

        return diffs.length > 0
          ? diffs.map((diff) => `• ${diff}`).join("\n")
          : `${actorName} cập nhật báo cáo công việc nhưng không thay đổi dữ liệu chính.`;
      };
      const buildPlanDetails = (targetPlanId: number) => {
        if (!currentWorklogId || !oldW) {
          return `${actorName} báo cáo công việc thực hiện trong tuần: ${payload.description || "(chưa có nội dung)"}`;
        }

        const diffs: string[] = [];
        if (oldW.planId !== targetPlanId) {
          diffs.push(`Kế hoạch: "${oldW.planTitle || fallbackText}" -> "${plans.find((p) => p.id === targetPlanId)?.title || fallbackText}"`);
        }
        if (JSON.stringify(oldW.categoryIds || []) !== JSON.stringify(payload.categoryIds || [])) {
          diffs.push(`Công nghệ: ${stringifyCategories(oldW.categoryIds, oldW.categoryTitle)} -> ${stringifyCategories(payload.categoryIds)}`);
        }
        if (oldW.phaseId !== payload.phaseId) {
          diffs.push(`Giai đoạn: ${findTitle(phaseOptions, oldW.phaseId, oldW.phaseTitle)} -> ${findTitle(phaseOptions, payload.phaseId)}`);
        }
        if (oldW.statusId !== payload.statusId) {
          diffs.push(`Kết quả dự án: ${findTitle(statusOptions, oldW.statusId, oldW.statusTitle)} -> ${findTitle(statusOptions, payload.statusId)}`);
        }
        if (oldW.effort !== payload.effort) {
          diffs.push(`Thời lượng: ${formatEffortWithDayUnit(oldW.effort)} -> ${formatEffortWithDayUnit(payload.effort)}`);
        }
        if ((oldW.description || "") !== (payload.description || "")) {
          diffs.push(`Công việc thực hiện trong Tuần: "${oldW.description || ""}" -> "${payload.description || ""}"`);
        }
        if ((oldW.nextPlan || "") !== (payload.nextPlan || "")) {
          diffs.push(`Kế hoạch tiếp: "${oldW.nextPlan || ""}" -> "${payload.nextPlan || ""}"`);
        }
        if ((oldW.risk || "") !== (payload.risk || "")) {
          diffs.push(`Rủi ro: "${oldW.risk || ""}" -> "${payload.risk || ""}"`);
        }
        if ((oldW.recommendation || "") !== (payload.recommendation || "")) {
          diffs.push(`Đề xuất: "${oldW.recommendation || ""}" -> "${payload.recommendation || ""}"`);
        }

        return diffs.length > 0
          ? diffs.map((diff) => `• ${diff}`).join("\n")
          : `${actorName} cập nhật báo cáo công việc nhưng không thay đổi dữ liệu chính.`;
      };

      if (currentWorklogId && oldW) {
        if (oldW.projectId && oldW.projectId !== payload.projectId) {
          void projectRepo.current.addHistory(
            oldW.projectId,
            "Cập nhật báo cáo công việc",
            `• ${actorName} đã chuyển báo cáo này sang dự án khác.`,
          );
        }
        if (oldW.planId && oldW.planId !== payload.planId) {
          void planRepo.current.addHistory(
            oldW.planId,
            "Cập nhật báo cáo công việc",
            `• ${actorName} đã chuyển báo cáo này sang kế hoạch khác.`,
          );
        }
      }

      if (payload.projectId) {
        void projectRepo.current.addHistory(
          payload.projectId,
          currentWorklogId ? "Cập nhật báo cáo công việc" : "Tạo báo cáo công việc",
          buildProjectDetails(payload.projectId),
        );
      }

      if (payload.planId) {
        void planRepo.current.addHistory(
          payload.planId,
          currentWorklogId ? "Cập nhật báo cáo công việc" : "Tạo báo cáo công việc",
          buildPlanDetails(payload.planId),
        );
      }
    }

    return result.data;
  }, [form, worklogId, toast, categoryOptions, phaseOptions, statusOptions, scopeOptions, projects, plans]);

  // Auto-load existing worklog when context changes
  React.useEffect(() => {
    // If not active (e.g. looking at project details tab), do not auto-load
    if (!isActiveParam) return;

    // If worklogId was explicitly passed as prop (edit mode from outside), don't auto-load
    if (worklogId) return; 
    
    // Only auto-load if we have enough context
    if (!form.week || !form.year || !form.activityType) return;
    if (form.activityType === "Project" && !form.projectId) return;
    if (form.activityType && form.activityType !== "Project" && !form.planId) return;

    let isActive = true;

    const checkExisting = async () => {
      const email = context.pageContext.user?.email || "";
      const existing = await worklogRepo.current.getExistingWorklog(
        email, form.week, form.year, form.projectId, form.planId
      );

      // Chốt chặn 2: Chống Race Condition
      // Nếu user đã chuyển sang tuần/dự án khác trước khi request này về thì huỷ kết quả này
      if (!isActive) return;

      if (existing) {
        setCurrentWorklogId(existing.id);
        existingWorklogRef.current = existing;
        
        let planEndDate: string | undefined;
        if (existing.planId) {
          const matchedPlan = plans.find((p) => p.id === existing.planId);
          planEndDate = matchedPlan?.endDate;
        }

        const loadedForm = {
          week: existing.week,
          year: existing.year,
          activityType: existing.activityType,
          projectId: existing.projectId,
          planId: existing.planId,
          categoryIds: existing.categoryIds || [],
          phaseId: existing.phaseId,
          currentProgress: existing.currentProgress || "",
          statusId: existing.statusId,
          endDate: planEndDate,
          effort: existing.effort,
          scopeIds: existing.scopeIds && existing.scopeIds.length > 0
            ? existing.scopeIds
            : existing.scopeId
              ? [existing.scopeId]
              : [],
          description: existing.description,
          nextPlan: existing.nextPlan || "",
          risk: existing.risk || "",
          recommendation: existing.recommendation || "",
        };
        
        setForm(loadedForm);
        originalFormRef.current = loadedForm;
        toast.info(`Tự động tải nội dung báo cáo của Tuần ${form.week}.`);
      } else {
        // Changed to a context with no worklog
        setCurrentWorklogId(undefined);
        existingWorklogRef.current = null;
        originalFormRef.current = null; // Forces recapture of baseline

        setForm(prev => {
          const next = {
            ...prev,
            effort: 1,
            description: "",
            nextPlan: "",
            risk: "",
            recommendation: "",
          };

          if (prev.activityType === "Project" && prev.projectId) {
            const project = projects.find(p => p.id === prev.projectId);
            next.phaseId = project?.milestoneId;
            next.currentProgress = project?.currentProgress || "";
            next.statusId = project?.statusId;
            next.categoryIds = project?.technologyIds || [];
            next.scopeIds = [];
            next.endDate = undefined;
          } else if (prev.activityType && prev.activityType !== "Project" && prev.planId) {
            const plan = plans.find(p => p.id === prev.planId);
            next.categoryIds = plan?.categoryId ? [plan.categoryId] : [];
            next.phaseId = plan?.phaseId;
            next.statusId = plan?.statusId;
            next.endDate = plan?.endDate;
            next.scopeIds = [];
            next.currentProgress = "";
          } else {
            next.categoryIds = [];
            next.phaseId = undefined;
            next.statusId = undefined;
            next.scopeIds = [];
            next.endDate = undefined;
            next.currentProgress = "";
          }

          return next;
        });
      }
    };
    void checkExisting();

    return () => {
      isActive = false;
    };
  }, [form.week, form.year, form.projectId, form.planId, form.activityType, worklogId, context.pageContext.user?.email, plans, projects, isActiveParam]);

  return {
    form, setField,
    loading, saving, error, errors,
    projects, plans: availablePlans,
    categoryOptions, phaseOptions, statusOptions, scopeOptions,
    handleSubmit,
    originalForm: originalFormRef.current,
    isEdit: !!currentWorklogId,
  };
};
