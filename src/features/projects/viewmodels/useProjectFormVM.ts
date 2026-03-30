import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IProject, IProjectInput } from "../models/IProject";
import type { ICategory } from "@features/categories/models/ICategory";
import ProjectRepository from "../repositories/ProjectRepository";
import ProjectService from "../services/ProjectService";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import CategoryRepository from "@features/categories/repositories/CategoryRepository";
import { PROJECT_GROUPS } from "../config/constants";
import { safeAction, createLogger } from "@core/helper";
import { useToast } from "@core/ui";

const logger = createLogger("ProjectFormVM");

export interface ICategoryOption {
  id: number;
  title: string;
  group: string;
}

export interface IPersonOption {
  id: number;
  title: string;
  email: string;
}

interface FormState {
  projectCode: string;
  title: string;
  description: string;
  startDate: string;
  milestoneId: number | undefined;
  progressId: number | undefined;
  statusId: number | undefined;
  customer: string;
  businessUnitCode: string;
  am: string;
  technologyIds: number[];
  leaderEmail: string;
  memberEmails: string[];
  isSyncedFromPMS: boolean;
}

const EMPTY_FORM: FormState = {
  projectCode: "",
  title: "",
  description: "",
  startDate: "",
  milestoneId: undefined,
  progressId: undefined,
  statusId: undefined,
  customer: "",
  businessUnitCode: "",
  am: "",
  technologyIds: [],
  leaderEmail: "",
  memberEmails: [],
  isSyncedFromPMS: false,
};

export const useProjectFormVM = (
  context: WebPartContext,
  projectId?: number,
) => {
  const repoRef = React.useRef(new ProjectRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const catRepoRef = React.useRef(new CategoryRepository(context));
  const serviceRef = React.useRef(
    new ProjectService(repoRef.current, deptRepoRef.current),
  );

  const toast = useToast();

  const [form, setForm] = React.useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  // Lookup options from CAT
  const [milestoneOptions, setMilestoneOptions] = React.useState<ICategoryOption[]>([]);
  const [progressOptions, setProgressOptions] = React.useState<ICategoryOption[]>([]);
  const [statusOptions, setStatusOptions] = React.useState<ICategoryOption[]>([]);
  const [technologyOptions, setTechnologyOptions] = React.useState<ICategoryOption[]>([]);

  // BU options from LST_Departments
  const [buOptions, setBuOptions] = React.useState<{ code: string; name: string }[]>([]);

  // Employee options (for Leader / Members picker)
  const [personOptions, setPersonOptions] = React.useState<IPersonOption[]>([]);
  const [buEmailSet, setBuEmailSet] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    if (!form.businessUnitCode) {
      setBuEmailSet(new Set());
      return;
    }
    let isMounted = true;
    deptRepoRef.current.getEmailsByDeptCode(form.businessUnitCode).then((emails) => {
      if (isMounted) setBuEmailSet(new Set(emails));
    });
    return () => {
      isMounted = false;
    };
  }, [form.businessUnitCode]);

  const amOptions = React.useMemo(() => {
    if (buEmailSet.size === 0) return [];
    return personOptions.filter((p) => buEmailSet.has(p.email));
  }, [personOptions, buEmailSet]);

  // Load lookup data + existing project
  React.useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        // Load categories
        const allCats = await catRepoRef.current.getAll();
        setMilestoneOptions(allCats.filter(c => c.group === PROJECT_GROUPS.MILESTONE).map(c => ({ id: c.id, title: c.title, group: c.group })));
        setProgressOptions(allCats.filter(c => c.group === PROJECT_GROUPS.PROGRESS).map(c => ({ id: c.id, title: c.title, group: c.group })));
        setStatusOptions(allCats.filter(c => c.group === PROJECT_GROUPS.STATUS).map(c => ({ id: c.id, title: c.title, group: c.group })));
        setTechnologyOptions(allCats.filter(c => c.group === PROJECT_GROUPS.TECHNOLOGY).map(c => ({ id: c.id, title: c.title, group: c.group })));

        // Load BU list from departments (depts without parent or code pattern)
        const depts = await deptRepoRef.current.getAllDepartments();
        const buDepts = depts.filter(d => d.Code && d.Code.startsWith("BU"));
        setBuOptions(buDepts.map(d => ({ code: d.Code, name: d.Title })));

        // Load employees for people picker (scoped by role)
        const employees = await deptRepoRef.current.getAllEmployees();
        const userEmail = (context.pageContext.user?.email || "").toLowerCase();
        const role = await deptRepoRef.current.getUserSRMRole(userEmail);

        let allowedEmails: Set<string> | null = null;
        if (role === SRMRole.Manager) {
          // Manager: toàn bộ nhân viên TVGP + phòng con
          const centerEmails = await deptRepoRef.current.getCenterEmails();
          allowedEmails = new Set(centerEmails);
        } else if (role === SRMRole.UnitManager) {
          // UnitManager: chỉ nhân viên trong phòng mình
          const profile = await deptRepoRef.current.getEmployeeProfile(userEmail);
          if (profile?.deptCode) {
            const deptEmails = await deptRepoRef.current.getEmailsByDeptCode(profile.deptCode);
            allowedEmails = new Set(deptEmails);
          }
        }

        const filteredEmployees = allowedEmails
          ? employees.filter((e) => allowedEmails!.has(e.email))
          : employees;
        setPersonOptions(filteredEmployees.map(e => ({ id: e.id, title: e.name, email: e.email })));

        // Load existing project if editing
        if (projectId) {
          const project = await repoRef.current.getById(projectId);
          if (project) {
            setForm({
              projectCode: project.projectCode || "",
              title: project.title,
              description: project.description,
              startDate: project.startDate || "",
              milestoneId: project.milestoneId,
              progressId: project.progressId,
              statusId: project.statusId,
              customer: project.customer,
              businessUnitCode: project.businessUnitCode,
              am: project.am,
              technologyIds: project.technologyIds,
              leaderEmail: project.leaderEmail || "",
              memberEmails: project.memberEmails || [],
              isSyncedFromPMS: project.isSyncedFromPMS,
            });
          }
        }
      } catch (err) {
        logger.error("init error:", err);
        setError("Không thể tải dữ liệu form.");
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [projectId]);

  const setField = React.useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      setErrors((prev) => ({ ...prev, [key]: "" }));
    },
    [],
  );

  const handleSubmit = React.useCallback(
    async (): Promise<IProject | null> => {
      // Bỏ isSyncedFromPMS khỏi payload
      const { isSyncedFromPMS, ...restForm } = form;
      const payload: IProjectInput = {
        ...restForm,
        leaderEmail: form.leaderEmail,
        memberEmails: form.memberEmails,
      };

      // Client-side validate
      try {
        serviceRef.current.validate(payload);
      } catch (err: any) {
        toast.error(err.message);
        return null;
      }

      setSaving(true);
      let result;
      if (projectId) {
        result = await safeAction(
          () => serviceRef.current.update(projectId, payload),
          "Cập nhật dự án",
        );
      } else {
        result = await safeAction(
          () => serviceRef.current.create(payload),
          "Tạo dự án",
        );
      }
      setSaving(false);

      if (!result.success) {
        toast.error(result.error);
        return null;
      }

      toast.success(projectId ? "Cập nhật dự án thành công!" : "Tạo dự án thành công!");
      return result.data;
    },
    [form, projectId, toast],
  );

  return {
    form,
    setField,
    loading,
    saving,
    error,
    errors,
    milestoneOptions,
    progressOptions,
    statusOptions,
    technologyOptions,
    buOptions,
    personOptions,
    amOptions,
    handleSubmit,
  };
};
