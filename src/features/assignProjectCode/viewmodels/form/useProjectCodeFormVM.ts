import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import AssignProjectCodeService from "../../services/AssignProjectCodeService";
import type {
  IProjectCode,
  ProjectCodeStatus,
} from "../../models/IProjectCode";
import type { IMergedProjectItem } from "../../models/IMergedProjectItem";
import type { IProjectCodeInput } from "../../repositories/ProjectCodeRepository";
import type { IProjectInput } from "../../repositories/ProjectRepository";
import {
  DEFAULT_PROJECT_CODE_STATUS,
  FIELD_LABELS,
  UserRole,
  OTHER_CUSTOMER_VALUE,
  type IChangeLogEntry,
} from "../../config/constants";
import { safeAction, safeCall, createLogger } from "@core/helper";

const logger = createLogger("ProjectCodeFormVM");

export interface IProjectCodeFormState {
  title: string;
  bu: string;
  projectName: string;
  investor: string;
  otherCustomer: string;
  typeOfBusiness: string;
  description: string;
  budget: number;
  procurementMethod: string;
  projectYear: number;
  amEmail?: string;
}

export type ProjectCodeFormMode = "create" | "edit";

const createInitialState = (year: number): IProjectCodeFormState => ({
  title: "",
  bu: "",
  projectName: "",
  investor: "",
  otherCustomer: "",
  typeOfBusiness: "",
  description: "",
  budget: 0,
  procurementMethod: "",
  projectYear: year,
  amEmail: "",
});

export const useProjectCodeFormVM = (
  context: WebPartContext,
  mode: ProjectCodeFormMode,
  year: number,
  codeId?: number,
  existingBu?: string,
  existingItem?: IMergedProjectItem,
  service?: AssignProjectCodeService,
  getSubmitStatus?: (budget?: number) => ProjectCodeStatus,
  currentUser?: { email: string; displayName: string },
  userRole?: string,
) => {
  const serviceRef = React.useRef(
    service || new AssignProjectCodeService(context),
  );

  const [form, setForm] = React.useState<IProjectCodeFormState>(
    createInitialState(year),
  );
  const [loading, setLoading] = React.useState(
    mode === "edit" && !existingItem,
  );
  const [saving, setSaving] = React.useState(false);
  const [savingDraft, setSavingDraft] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [projectDetailId, setProjectDetailId] = React.useState<
    number | undefined
  >(existingItem?.projectDetailId);

  React.useEffect(() => {
    if (mode !== "edit") return;

    if (existingItem) {
      setForm({
        title: existingItem.title,
        bu: existingItem.bu,
        projectName: existingItem.projectName || "",
        investor: existingItem.investor || "",
        otherCustomer: existingItem.otherCustomer || "",
        typeOfBusiness: existingItem.typeOfBusiness || "",
        description: existingItem.description || "",
        budget: existingItem.budget || 0,
        procurementMethod: existingItem.procurementMethod || "",
        projectYear: year,
      });
      setProjectDetailId(existingItem.projectDetailId);
      setLoading(false);
      return;
    }

    const load = async () => {
      if (!codeId) {
        setError("Thiếu thông tin mã dự án cần chỉnh sửa.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);

      const codeResult = await safeAction(
        () => serviceRef.current.getCodeById(year, codeId),
        "Tải mã dự án",
      );
      if (!codeResult.success) {
        setError(codeResult.error);
        setLoading(false);
        return;
      }
      const codeItem = codeResult.data;
      if (!codeItem) {
        setError("Không tìm thấy mã dự án.");
        setLoading(false);
        return;
      }

      let projectData: Partial<IProjectCodeFormState> = {};
      if (codeItem.bu && codeItem.projectId) {
        const projects = await safeCall(
          () => serviceRef.current.getProjectsByYearAndBU(year, codeItem.bu),
          [],
          `Tải project detail BU ${codeItem.bu}`,
        );
        const matchingProject = projects.find(
          (p) => p.projectId === codeItem.projectId,
        );
        if (matchingProject) {
          setProjectDetailId(matchingProject.id);
          projectData = {
            projectName: matchingProject.projectName,
            investor: matchingProject.investor,
            otherCustomer: matchingProject.otherCustomer,
            typeOfBusiness: matchingProject.typeOfBusiness,
            description: matchingProject.description,
            budget: matchingProject.budget,
            procurementMethod: matchingProject.procurementMethod,
          };
        }
      }

      setForm({
        title: codeItem.title,
        bu: codeItem.bu,
        projectName: projectData.projectName || "",
        investor: projectData.investor || "",
        otherCustomer: projectData.otherCustomer || "",
        typeOfBusiness: projectData.typeOfBusiness || "",
        description: projectData.description || "",
        budget: projectData.budget || 0,
        procurementMethod: projectData.procurementMethod || "",
        projectYear: year,
        amEmail: existingItem?.am?.email || "",
      });
      setLoading(false);
    };

    load();
  }, [codeId, mode, year, existingItem, currentUser, userRole]);

  React.useEffect(() => {
    if (mode === "create" && existingBu) {
      setForm((prev) => ({ ...prev, bu: existingBu }));
    }
  }, [mode, existingBu]);

  const updateForm = React.useCallback(
    (changes: Partial<IProjectCodeFormState>) => {
      setError(null);
      setForm((prev) => {
        const next = { ...prev, ...changes };
        // Auto-clear otherCustomer when switching away from "Khác"
        if (
          "investor" in changes &&
          changes.investor !== OTHER_CUSTOMER_VALUE
        ) {
          next.otherCustomer = "";
        }
        return next;
      });
    },
    [],
  );

  const validate = (state: IProjectCodeFormState): string | null => {
    if (!state.typeOfBusiness.trim()) return "Vui lòng chọn loại hình kinh doanh.";
    if (!state.bu.trim()) return "Vui lòng chọn BU.";
    if (!state.projectName.trim()) return "Tên dự án không được bỏ trống.";
    if (!state.budget || state.budget <= 0) return "Vui lòng nhập ngân sách dự kiến.";
    if (
      state.investor === OTHER_CUSTOMER_VALUE &&
      !state.otherCustomer.trim()
    ) {
      return "Vui lòng nhập tên chủ đầu tư.";
    }
    return null;
  };

  const validateDraft = (state: IProjectCodeFormState): string | null => {
    if (!state.bu.trim()) return "Vui lòng chọn BU.";
    return null;
  };

  const save = async (): Promise<{
    code: IProjectCode;
    projectDetailId: number;
  } | null> => {
    const validationError = validate(form);
    if (validationError) {
      setError(validationError);
      return null;
    }

    setSaving(true);
    setError(null);

    const result = await safeAction(async () => {
      let projectId: string;
      if (mode === "edit" && codeId) {
        const existing = await serviceRef.current.getCodeById(year, codeId);
        if (!existing?.projectId) {
          setError("Không tìm thấy mã liên kết dự án.");
          setSaving(false);
          return null;
        }
        projectId = existing.projectId;
      } else {
        projectId = `PRJ-${Date.now()}`;
      }

      const autoTitle = form.projectName.trim();

      const codePayload: IProjectCodeInput = {
        title: autoTitle,
        bu: form.bu,
        projectId,
        status: getSubmitStatus
          ? getSubmitStatus(form.budget)
          : DEFAULT_PROJECT_CODE_STATUS,
      };

      let codeResult: IProjectCode;
      if (mode === "edit" && codeId) {
        if (codePayload.status === "Approved") {
          codeResult = await serviceRef.current.updateCodeWithAutoApproval(
            year,
            codeId,
            codePayload,
            form.typeOfBusiness,
          );
        } else {
          codeResult = await serviceRef.current.updateCode(
            year,
            codeId,
            codePayload,
          );
        }
      } else {
        if (codePayload.status === "Approved") {
          codeResult = await serviceRef.current.createCodeWithAutoApproval(
            year,
            codePayload,
            form.typeOfBusiness,
          );
        } else {
          codeResult = await serviceRef.current.createCode(year, codePayload);
        }
      }

      // ── Resolve correct userId on TARGET site (cross-site safe) ──
      const userEmail =
        form.amEmail ||
        currentUser?.email ||
        context.pageContext?.legacyPageContext?.userLoginName ||
        "";
      let resolvedAmId: number | undefined;
      if (userEmail) {
        try {
          resolvedAmId = await serviceRef.current.resolveUserId(userEmail);
        } catch (err) {
          logger.error("[AM] ensureUser failed:", err);
          setError("Không thể xác định AM trên SharePoint. Vui lòng thử lại.");
          setSaving(false);
          return null;
        }
      }

      logger.table({
        "[DEBUG AM] userEmail": userEmail,
        "[DEBUG AM] resolvedAmId (target site)": resolvedAmId,
        "[DEBUG AM] legacyPageContext.userId (local site)":
          context.pageContext?.legacyPageContext?.userId,
      });

      const projectPayload: IProjectInput = {
        title: autoTitle,
        projectName: form.projectName.trim(),
        investor: form.investor,
        otherCustomer:
          form.investor === OTHER_CUSTOMER_VALUE
            ? form.otherCustomer.trim()
            : "",
        typeOfBusiness: form.typeOfBusiness,
        description: form.description?.trim(),
        budget: form.budget,
        procurementMethod: form.procurementMethod,
        projectYear: year,
        projectId,
        amId: resolvedAmId,
      };

      let finalDetailId: number;
      if (mode === "edit" && projectDetailId) {
        await serviceRef.current.updateProject(
          year,
          form.bu,
          projectDetailId,
          projectPayload,
        );
        finalDetailId = projectDetailId;
      } else {
        const created = await serviceRef.current.createProject(
          year,
          form.bu,
          projectPayload,
        );
        finalDetailId = created.id;
      }

      // ── ChangeLog Tracking (Chỉ áp dụng khi EDIT đơn đã APPROVED) ──
      if (
        mode === "edit" &&
        codeId &&
        existingItem &&
        existingItem.status === "Approved" &&
        currentUser
      ) {
        const diffFields = [
          {
            key: "projectName",
            old: existingItem.projectName,
            new: form.projectName,
          },
          { key: "investor", old: existingItem.investor, new: form.investor },
          {
            key: "otherCustomer",
            old: existingItem.otherCustomer,
            new: form.otherCustomer,
          },
          {
            key: "typeOfBusiness",
            old: existingItem.typeOfBusiness,
            new: form.typeOfBusiness,
          },
          {
            key: "description",
            old: existingItem.description,
            new: form.description,
          },
          { key: "budget", old: existingItem.budget, new: form.budget },
          {
            key: "procurementMethod",
            old: existingItem.procurementMethod,
            new: form.procurementMethod,
          },
        ];

        const changes = diffFields
          .filter((d) => (d.old || "") !== (d.new || ""))
          .map((d) => ({
            field: d.key,
            label: FIELD_LABELS[d.key] || d.key,
            oldValue: String(d.old || ""),
            newValue: String(d.new || ""),
          }));

        if (changes.length > 0) {
          const logEntry: IChangeLogEntry = {
            timestamp: new Date().toISOString(),
            editorName: currentUser.displayName || currentUser.email,
            editorEmail: currentUser.email,
            editorRole: userRole || "",
            changes,
          };
          await serviceRef.current.appendChangeLog(year, codeId, logEntry);
        }
      }

      return { code: codeResult, projectDetailId: finalDetailId };
    }, "Lưu mã dự án");

    setSaving(false);

    if (!result.success) {
      setError(result.error);
      return null;
    }
    return result.data ?? null;
  };

  const saveDraft = async (): Promise<{
    code: IProjectCode;
    projectDetailId: number;
  } | null> => {
    const validationError = validateDraft(form);
    if (validationError) {
      setError(validationError);
      return null;
    }

    setSavingDraft(true);
    setError(null);

    const result = await safeAction(async () => {
      let projectId: string;
      if (mode === "edit" && codeId) {
        const existing = await serviceRef.current.getCodeById(year, codeId);
        if (!existing?.projectId) {
          setError("Không tìm thấy mã liên kết dự án.");
          setSavingDraft(false);
          return null;
        }
        projectId = existing.projectId;
      } else {
        projectId = `PRJ-${Date.now()}`;
      }

      const autoTitle = form.projectName.trim();

      const codePayload: IProjectCodeInput = {
        title: autoTitle,
        bu: form.bu,
        projectId,
        status: DEFAULT_PROJECT_CODE_STATUS, // always "Draft"
      };

      let codeResult: IProjectCode;
      if (mode === "edit" && codeId) {
        codeResult = await serviceRef.current.updateCode(
          year,
          codeId,
          codePayload,
        );
      } else {
        codeResult = await serviceRef.current.createCode(year, codePayload);
      }

      // ── Resolve correct userId on TARGET site (cross-site safe) ──
      const userEmail =
        form.amEmail ||
        currentUser?.email ||
        context.pageContext?.legacyPageContext?.userLoginName ||
        "";
      let resolvedAmId: number | undefined;
      if (userEmail) {
        try {
          resolvedAmId = await serviceRef.current.resolveUserId(userEmail);
        } catch (err) {
          logger.error("[AM] ensureUser failed:", err);
          setError("Không thể xác định AM trên SharePoint. Vui lòng thử lại.");
          setSavingDraft(false);
          return null;
        }
      }

      const projectPayload: IProjectInput = {
        title: autoTitle,
        projectName: form.projectName.trim(),
        investor: form.investor,
        otherCustomer:
          form.investor === OTHER_CUSTOMER_VALUE
            ? form.otherCustomer.trim()
            : "",
        typeOfBusiness: form.typeOfBusiness,
        description: form.description?.trim(),
        budget: form.budget,
        procurementMethod: form.procurementMethod,
        projectYear: year,
        projectId,
        amId: resolvedAmId,
      };

      let finalDetailId: number;
      if (mode === "edit" && projectDetailId) {
        await serviceRef.current.updateProject(
          year,
          form.bu,
          projectDetailId,
          projectPayload,
        );
        finalDetailId = projectDetailId;
      } else {
        const created = await serviceRef.current.createProject(
          year,
          form.bu,
          projectPayload,
        );
        finalDetailId = created.id;
      }

      return { code: codeResult, projectDetailId: finalDetailId };
    }, "Lưu nháp");

    setSavingDraft(false);

    if (!result.success) {
      setError(result.error);
      return null;
    }
    return result.data ?? null;
  };

  return {
    form,
    loading,
    saving,
    savingDraft,
    error,

    updateForm,
    save,
    saveDraft,
  };
};

export type UseProjectCodeFormVMReturn = ReturnType<
  typeof useProjectCodeFormVM
>;
