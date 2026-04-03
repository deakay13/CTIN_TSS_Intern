import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IWorklog, IWorklogInput, ActivityType, IPlan, IPlanInput } from "../models/IWorklog";
import WorklogRepository from "../repositories/WorklogRepository";
import PlanRepository from "../repositories/PlanRepository";
import WeeklyReportRepository from "../repositories/WeeklyReportRepository";
import WorklogService from "../services/WorklogService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import ProjectRepository from "@features/projects/repositories/ProjectRepository";
import CategoryRepository from "@features/categories/repositories/CategoryRepository";
import type { IProject } from "@features/projects/models/IProject";
import { getCurrentWeek } from "../services/WeekHelper";
import { WORKLOG_CAT_GROUPS } from "../config/constants";
import { safeAction, createLogger } from "@core/helper";
import { useToast } from "@core/ui";

const logger = createLogger("WorklogFormVM");

interface IFormState {
  week: number;
  year: number;
  activityType: ActivityType;
  projectId?: number;
  planId?: number;
  categoryId?: number;
  phaseId?: number;
  statusId?: number;
  endDate?: string;
  effort: number;
  scope: string;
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
  scope: "",
  description: "",
  nextPlan: "",
  risk: "",
  recommendation: "",
};

export const useWorklogFormVM = (context: WebPartContext, worklogId?: number, preselectedProjectId?: number) => {
  const worklogRepo = React.useRef(new WorklogRepository(context));
  const planRepo = React.useRef(new PlanRepository(context));
  const reportRepo = React.useRef(new WeeklyReportRepository(context));
  const deptRepo = React.useRef(new DepartmentRepository(context));
  const projectRepo = React.useRef(new ProjectRepository(context));
  const catRepo = React.useRef(new CategoryRepository(context));
  const service = React.useRef(
    new WorklogService(worklogRepo.current, planRepo.current, reportRepo.current, deptRepo.current),
  );

  const toast = useToast();

  const [form, setForm] = React.useState<IFormState>(INITIAL_FORM);
  const [loading, setLoading] = React.useState(!!worklogId);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  // Lookup data
  const [projects, setProjects] = React.useState<IProject[]>([]);
  const [plans, setPlans] = React.useState<IPlan[]>([]);
  const [categoryOptions, setCategoryOptions] = React.useState<{ id: number; title: string }[]>([]);
  const [phaseOptions, setPhaseOptions] = React.useState<{ id: number; title: string }[]>([]);
  const [statusOptions, setStatusOptions] = React.useState<{ id: number; title: string }[]>([]);

  const setField = React.useCallback(
    <K extends keyof IFormState>(key: K, value: IFormState[K]) => {
      setErrors((errs) => ({ ...errs, [key]: "" }));
      setForm((prev) => {
        const next = { ...prev, [key]: value };
        
        // Auto-fill logic (FR-11)
        if (key === "projectId" && value) {
          const project = projects.find(p => p.id === value);
          if (project) {
            next.phaseId = project.progressId;
            next.statusId = project.statusId;
            // Project has multiple technologies, Worklog stores one category. Auto-fill the first if available.
            if (project.technologyIds && project.technologyIds.length > 0) {
              next.categoryId = project.technologyIds[0];
            }
          }
        } else if (key === "planId" && value) {
          const plan = plans.find(p => p.id === value);
          if (plan) {
            next.categoryId = plan.categoryId;
            next.phaseId = plan.phaseId;
            next.statusId = plan.statusId;
            next.endDate = plan.endDate;
            // Auto-fill mô tả công việc từ nội dung kế hoạch (user có thể sửa lại)
            if (plan.content) next.description = plan.content;
          }
        } else if (key === "activityType") {
          // Reset project/plan and dependent fields when changing activity type
          next.projectId = undefined;
          next.planId = undefined;
          next.categoryId = undefined;
          next.phaseId = undefined;
          next.statusId = undefined;
          next.endDate = undefined;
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
              phaseId: targetProject.progressId,
              statusId: targetProject.statusId,
              categoryId: targetProject.technologyIds?.[0],
            }));
          }
        }

        // Load category options from CategoryProject list
        try {
          const allCats = await catRepo.current.getAll();
          setCategoryOptions(
            allCats.filter((c) => c.group === WORKLOG_CAT_GROUPS.CATEGORY).map((c) => ({ id: c.id, title: c.title })),
          );
          setPhaseOptions(
            allCats.filter((c) => c.group === WORKLOG_CAT_GROUPS.PHASE).map((c) => ({ id: c.id, title: c.title })),
          );
          setStatusOptions(
            allCats.filter((c) => c.group === WORKLOG_CAT_GROUPS.STATUS).map((c) => ({ id: c.id, title: c.title })),
          );
        } catch {
          logger.warn("Could not load category options");
        }

        // If editing, load existing worklog
        if (worklogId) {
          const existing = await worklogRepo.current.getById(worklogId);
          if (existing) {
            // P0 Security: Kiểm tra quyền sở hữu — chặn xem worklog người khác qua URL
            if (existing.employeeEmail.toLowerCase() !== email.toLowerCase()) {
              setError("Bạn không có quyền chỉnh sửa nhật ký này.");
              return;
            }
            // Nếu là loại Plan → lấy endDate từ plan đã load
            let planEndDate: string | undefined;
            if (existing.planId) {
              const matchedPlan = allPlans.find((p) => p.id === existing.planId);
              planEndDate = matchedPlan?.endDate;
            }

            setForm({
              week: existing.week,
              year: existing.year,
              activityType: existing.activityType,
              projectId: existing.projectId,
              planId: existing.planId,
              categoryId: existing.categoryId,
              phaseId: existing.phaseId,
              statusId: existing.statusId,
              endDate: planEndDate,
              effort: existing.effort,
              scope: existing.scope,
              description: existing.description,
              nextPlan: existing.nextPlan || "",
              risk: existing.risk || "",
              recommendation: existing.recommendation || "",
            });
          } else {
            setError("Không tìm thấy nhật ký công việc.");
          }
        } else {
          // No special init needed for new worklog
        }
      } catch (err) {
        logger.error("Init failed:", err);
        setError("Lỗi khi tải dữ liệu.");
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [worklogId, preselectedProjectId]);

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = React.useCallback(async (): Promise<IWorklog | null> => {
    setSaving(true);
    setError(null);

    // Client-side validate (Inline)
    const newErrors: Record<string, string> = {};
    if (!form.week || !form.year) newErrors.week = "Tuần là bắt buộc.";
    if (!form.activityType) newErrors.activityType = "Loại hoạt động là bắt buộc.";
    if (form.activityType === "Project" && !form.projectId) newErrors.projectId = "Dự án là bắt buộc.";
    if (form.activityType && form.activityType !== "Project" && !form.planId) newErrors.planId = "Kế hoạch là bắt buộc.";
    if (!form.categoryId && form.activityType) newErrors.categoryId = "Vui lòng chọn danh mục công nghệ.";
    if (!form.phaseId && form.activityType) newErrors.phaseId = "Vui lòng chọn giai đoạn.";
    if (!form.statusId && form.activityType) newErrors.statusId = "Vui lòng chọn trạng thái.";
    if (form.activityType && form.activityType !== "Project" && !form.endDate) newErrors.endDate = "Ngày kết thúc là bắt buộc.";
    if (!form.effort || form.effort < 0.5 || form.effort > 56) newErrors.effort = `Thời lượng phải từ 0.5 đến 56 giờ.`;
    if (form.effort && form.effort % 0.5 !== 0) newErrors.effort = "Thời lượng phải là bội số của 0.5 (ví dụ: 0.5, 1.0, 1.5...).";
    if (!form.description?.trim()) newErrors.description = "Mô tả công việc là bắt buộc.";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setSaving(false);
      return null;
    }

    const payload: IWorklogInput = {
      week: form.week,
      year: form.year,
      activityType: form.activityType,
      projectId: form.activityType === "Project" ? form.projectId : undefined,
      planId: form.activityType !== "Project" ? form.planId : undefined,
      categoryId: form.categoryId,
      phaseId: form.phaseId,
      statusId: form.statusId,
      endDate: form.activityType !== "Project" ? form.endDate : undefined,
      effort: form.effort,
      scope: form.scope,
      description: form.description,
      nextPlan: form.nextPlan,
      risk: form.risk,
      recommendation: form.recommendation,
    };

    const email = context.pageContext.user?.email || "";

    const result = await safeAction(
      () =>
        worklogId
          ? service.current.update(worklogId, payload, email)
          : service.current.create(payload, email),
      worklogId ? "Cập nhật nhật ký" : "Tạo nhật ký",
    );

    setSaving(false);

    if (!result.success) {
      setError(result.error);
      toast.error(result.error);
      return null;
    }

    toast.success(worklogId ? "Đã cập nhật nhật ký." : "Đã tạo nhật ký mới.");

    // Ghi lịch sử vào dự án liên quan (chạy nền — không chờ)
    if (payload.projectId && result.data) {
      const actorName = context.pageContext.user?.displayName || "Nhân viên";
      const action = worklogId ? "Cập nhật nhật ký công việc" : "Tạo nhật ký công việc mới";
      const details = `${actorName} đã ghi nhận ${payload.effort} giờ làm việc: ${payload.description || "(không có mô tả)"}`;
      void projectRepo.current.addHistory(payload.projectId, action, details);
    }

    return result.data;
  }, [form, worklogId, toast]);

  const [isPlanModalOpen, setPlanModalOpen] = React.useState(false);

  // ── Handle Create Plan ──────────────────────────────────────────────────────
  const handleCreatePlan = React.useCallback(async (payload: IPlanInput) => {
    try {
      const result = await safeAction(
        () => planRepo.current.create(payload),
        "Tạo kế hoạch mới"
      );
      
      if (result.success && result.data) {
        toast.success("Đã tạo kế hoạch thành công.");

        // Refresh plans list – chỉ lấy plans của user hiện tại
        const creatorEmail = context.pageContext.user?.email || "";
        const allPlans = await planRepo.current.getByCreator(creatorEmail);
        setPlans(allPlans);
        
        // Auto-select the newly created plan
        setField("planId", result.data.id);
        
        // Also auto-select phase, status, category, endDate from the payload
        // Note: setField("planId") uses stale plans state due to React batching,
        // so we explicitly set all fields from the payload here.
        if (payload.categoryId) setField("categoryId", payload.categoryId);
        if (payload.phaseId) setField("phaseId", payload.phaseId);
        if (payload.statusId) setField("statusId", payload.statusId);
        if (payload.endDate) setField("endDate", payload.endDate);
        // Auto-fill mô tả công việc từ nội dung kế hoạch
        if (payload.content) setField("description", payload.content);
        
        return true;
      } else {
        toast.error(result.error);
        return false;
      }
    } catch (err) {
      logger.error("handleCreatePlan failed:", err);
      toast.error("Lỗi hệ thống khi tạo kế hoạch.");
      return false;
    }
  }, [context, setField, toast]);

  return {
    form, setField,
    loading, saving, error, errors,
    projects, plans,
    categoryOptions, phaseOptions, statusOptions,
    handleSubmit,
    isPlanModalOpen, setPlanModalOpen,
    handleCreatePlan,
  };
};
