import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IProject, IProjectInput } from "../models/IProject";
import { CategoryRepository, type ICategory } from "@features/categories";
import ProjectRepository from "../repositories/ProjectRepository";
import ProjectService from "../services/ProjectService";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import { isProjectGroup } from "../config/constants";
import { safeAction, createLogger, convertToVietnameseFormat, scrollToFirstError, removeVietnameseTones } from "@core/helper";
import { useToast } from "@core/ui";

const logger = createLogger("ProjectFormVM");

function matchEmployeeEmail(empCode: string, employees: { email: string; name: string }[]): string | null {
  const cleanCode = removeVietnameseTones(empCode || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleanCode) return null;

  // 1. Khớp chính xác tiền tố email
  const matchByPrefix = employees.find(e => {
    const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    return prefix === cleanCode;
  });
  if (matchByPrefix) return matchByPrefix.email;

  // 2. Khớp bỏ chữ số cuối
  const codeWithoutTrailingDigits = cleanCode.replace(/\d+$/, "");
  if (codeWithoutTrailingDigits && codeWithoutTrailingDigits !== cleanCode) {
    const matchByStripped = employees.find(e => {
      const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
      return prefix === codeWithoutTrailingDigits;
    });
    if (matchByStripped) return matchByStripped.email;
  }

  // 3. Khớp theo tên nhân viên bỏ dấu
  const matchByName = employees.find(e => {
    const cleanName = removeVietnameseTones(e.name).toLowerCase().replace(/[^a-z0-9]/g, "");
    return cleanName === cleanCode;
  });
  if (matchByName) return matchByName.email;

  return null;
}

function normalizeEmploymentStatus(value?: string | null): string {
  return (value || "").trim().toLowerCase();
}

function isFormerEmploymentStatus(value?: string | null): boolean {
  const normalized = normalizeEmploymentStatus(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return normalized === "nghi viec" || normalized === "nghiviec";
}

function buildDepartmentScopeMap(
  departments: { Id: number; Code?: string; ParentDepartment?: { Id?: number } }[],
): Record<string, number[]> {
  const childrenByParent = new Map<number, number[]>();

  departments.forEach((dept) => {
    const parentId = dept.ParentDepartment?.Id;
    if (!parentId || !dept.Id) return;
    const list = childrenByParent.get(parentId) ?? [];
    list.push(dept.Id);
    childrenByParent.set(parentId, list);
  });

  const collect = (rootId: number): number[] => {
    const stack = [rootId];
    const visited = new Set<number>();
    const result: number[] = [];

    while (stack.length > 0) {
      const current = stack.pop();
      if (!current || visited.has(current)) continue;
      visited.add(current);
      result.push(current);
      (childrenByParent.get(current) || []).forEach((childId) => stack.push(childId));
    }

    return result;
  };

  const map: Record<string, number[]> = {};
  departments.forEach((dept) => {
    if (!dept.Code) return;
    const code = dept.Code.trim().toUpperCase();
    map[code] = collect(dept.Id);
  });

  return map;
}

function compareAmByStatusThenName(a: IPersonOption, b: IPersonOption): number {
  const aFormer = isFormerEmploymentStatus(a.employmentStatus);
  const bFormer = isFormerEmploymentStatus(b.employmentStatus);
  if (aFormer !== bFormer) return aFormer ? 1 : -1;
  return a.title.localeCompare(b.title, "vi");
}


export interface ICategoryOption {
  id: number;
  title: string;
  group: string;
  isFinish?: boolean;
}

export interface IPersonOption {
  id: number;
  title: string;
  email: string;
  departmentL2Ids?: number[];
  departmentL3Ids?: number[];
  employmentStatus?: string;
  statusTag?: string;
}

interface FormState {
  internalCode: string;
  regenerateInternalCode: boolean;
  title: string;
  description: string;
  startDate: string;
  milestoneId: number | undefined;
  currentProgress: string;
  statusId: number | undefined;
  budget: number | undefined;
  customer: string;
  businessUnitCode: string;
  am: string;
  technologyIds: number[];
  leaderEmail: string;
  memberEmails: string[];
}

const EMPTY_FORM: FormState = {
  internalCode: "",
  regenerateInternalCode: false,
  title: "",
  description: "",
  startDate: "",
  milestoneId: undefined,
  currentProgress: "",
  statusId: undefined,
  budget: undefined,
  customer: "",
  businessUnitCode: "",
  am: "",
  technologyIds: [],
  leaderEmail: "",
  memberEmails: [],
};

export const useProjectFormVM = (
  context: WebPartContext,
  currentUserEmail: string,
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
  const [isSyncedFromPMS, setIsSyncedFromPMS] = React.useState(false);
  const [currentUserRole, setCurrentUserRole] = React.useState<SRMRole>(SRMRole.Employee);
  const [pendingWarning, setPendingWarning] = React.useState<string | null>(null);

  const originalFormRef = React.useRef<FormState | null>(null);
  const loadedModifiedAtRef = React.useRef<string | null>(null);

  // Lookup options from CAT
  const [milestoneOptions, setMilestoneOptions] = React.useState<ICategoryOption[]>([]);
  const [statusOptions, setStatusOptions] = React.useState<ICategoryOption[]>([]);
  const [technologyOptions, setTechnologyOptions] = React.useState<ICategoryOption[]>([]);

  // BU options from LST_Departments
  const [buOptions, setBuOptions] = React.useState<{ code: string; name: string }[]>([]);
  const [customerOptions, setCustomerOptions] = React.useState<string[]>([]);

  // Employee options (for Leader / Members picker)
  const [personOptions, setPersonOptions] = React.useState<IPersonOption[]>([]);
  // memberOptions: giống personOptions nhưng Manager bị loại khỏi danh sách thành viên
  const [memberOptions, setMemberOptions] = React.useState<IPersonOption[]>([]);
  const [allPersonOptions, setAllPersonOptions] = React.useState<IPersonOption[]>([]); // To resolve AM cross-BU
  const [buCodeToDeptIds, setBuCodeToDeptIds] = React.useState<Record<string, number[]>>({});

  const amOptions = React.useMemo(() => {
    if (form.businessUnitCode === "Vietlot") {
      return [{ id: -99, title: "Vietlot", email: "Vietlot" }];
    }
    if (form.businessUnitCode) {
      const normalizedBuCode = form.businessUnitCode.trim().toUpperCase();
      const departmentIds = buCodeToDeptIds[normalizedBuCode] || [];

      const filteredByDepartment = allPersonOptions.filter((person) => {
        const hasMatchingDeptL2 = person.departmentL2Ids?.some((id) => departmentIds.includes(id));
        const hasMatchingDeptL3 = person.departmentL3Ids?.some((id) => departmentIds.includes(id));
        return hasMatchingDeptL2 || hasMatchingDeptL3;
      });

      const deduped = new Map<string, IPersonOption>();

      filteredByDepartment.forEach((person) => {
        deduped.set(person.email.toLowerCase(), {
          ...person,
          statusTag: isFormerEmploymentStatus(person.employmentStatus) ? "\u00B7 \u0110\u00E3 ngh\u1ec9 vi\u1ec7c" : undefined,
        });
      });

      if (form.am) {
        const existingAmKey = form.am.toLowerCase();
        const existingAm = deduped.get(existingAmKey);
        if (!existingAm) {
          const existingFromAll = allPersonOptions.find(
            (person) => person.email.toLowerCase() === form.am.toLowerCase(),
          );
          if (existingFromAll) {
            deduped.set(existingAmKey, {
              ...existingFromAll,
              statusTag: isFormerEmploymentStatus(existingFromAll.employmentStatus)
                ? "\u00B7 \u0110\u00E3 ngh\u1ec9 vi\u1ec7c"
                : undefined,
            });
          }
        }
      }

      return Array.from(deduped.values()).sort(compareAmByStatusThenName);
    }

    if (form.am) {
      const existing = allPersonOptions.find(
        (person) => person.email.toLowerCase() === form.am.toLowerCase(),
      );
      if (existing) {
        return [{
          ...existing,
          statusTag: isFormerEmploymentStatus(existing.employmentStatus)
            ? "\u00B7 \u0110\u00E3 ngh\u1ec9 vi\u1ec7c"
            : undefined,
        }];
      }
    }
    return [];
  }, [allPersonOptions, form.am, form.businessUnitCode, buCodeToDeptIds]);


  // Load lookup data + existing project
  React.useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        // Load categories
        const allCats = await catRepoRef.current.getAll();
        setMilestoneOptions(allCats.filter(c => isProjectGroup(c.group, "MILESTONE")).map(c => ({ id: c.id, title: c.title, group: c.group, isFinish: c.isFinish })));
        setStatusOptions(allCats.filter(c => isProjectGroup(c.group, "STATUS")).map(c => ({ id: c.id, title: c.title, group: c.group, isFinish: c.isFinish })));
        setTechnologyOptions(allCats.filter(c => isProjectGroup(c.group, "TECHNOLOGY")).map(c => ({ id: c.id, title: c.title, group: c.group })));

        // Load BU list from departments (depts without parent or code pattern)
        const depts = await deptRepoRef.current.getAllDepartments();
        const buCodeMap = buildDepartmentScopeMap(depts);
        setBuCodeToDeptIds(buCodeMap);
        const buDepts = depts.filter(d => d.Code && d.Code.startsWith("BU"));
        const options = buDepts.map(d => ({ code: d.Code, name: d.Title }));
        if (!options.some(o => o.code === "Vietlot")) {
          options.push({ code: "Vietlot", name: "Vietlot" });
        }
        options.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }));
        setBuOptions(options);

        // Load employees for people picker (scoped by role)
        const employees = await deptRepoRef.current.getAllEmployees();
        const userEmail = currentUserEmail.toLowerCase();
        const role = await deptRepoRef.current.getUserSRMRole(userEmail);
        setCurrentUserRole(role);

        const customerOptionsResult = await safeAction(
          () => serviceRef.current.getProjectsByScope(userEmail),
          "Tải danh sách khách hàng",
        );
        if (customerOptionsResult.success) {
          const distinctCustomers = Array.from(
            new Set(
              customerOptionsResult.data
                .map((project) => project.customer?.trim())
                .filter((customer): customer is string => !!customer),
            ),
          ).sort((a, b) => a.localeCompare(b));
          setCustomerOptions(distinctCustomers);
        } else {
          setCustomerOptions([]);
        }

        let allowedEmails: Set<string> | null = null;
        if (role === SRMRole.Manager || role === SRMRole.UnitManager) {
          // Manager / UnitManager: toàn bộ nhân viên TVGP + phòng con
          const centerEmails = await deptRepoRef.current.getCenterEmails();
          allowedEmails = new Set(centerEmails);
        }

        const filteredEmployees = allowedEmails
          ? employees.filter((e) => allowedEmails!.has(e.email))
          : employees;
        const toPersonOption = (employee: {
          id: number;
          name: string;
          email: string;
          departmentL2Ids?: number[];
          departmentL3Ids?: number[];
          employmentStatus?: string;
        }) => ({
          id: employee.id,
          title: employee.name,
          email: employee.email,
          departmentL2Ids: employee.departmentL2Ids,
          departmentL3Ids: employee.departmentL3Ids,
          employmentStatus: employee.employmentStatus,
        });
        setPersonOptions(filteredEmployees.map(toPersonOption));
        setAllPersonOptions(employees.map(toPersonOption));

        // Manager không được tự add mình vào Members — loại email của họ ra khỏi memberOptions
        const memberList = role === SRMRole.Manager
          ? filteredEmployees.filter(e => e.email.toLowerCase() !== userEmail)
          : filteredEmployees;
        setMemberOptions(memberList.map(e => ({ id: e.id, title: e.name, email: e.email })));

        // Load existing project if editing
        if (projectId) {
          const userEmail = currentUserEmail.toLowerCase();
          const project = await serviceRef.current.getById(projectId, userEmail);
          if (project) {
            // Guard: nếu đã theo dõi APC thì lock 3 field matching criteria
            setIsSyncedFromPMS(project.isSyncedFromPMS);
            const initialData = {
              internalCode: project.internalCode || "",
              regenerateInternalCode: false,
              title: project.title,
              description: project.description,
              startDate: project.startDate ? convertToVietnameseFormat(project.startDate) : "",
              milestoneId: project.milestoneId,
              currentProgress: project.currentProgress || "",
              statusId: project.statusId,
              budget: project.budget,
              customer: project.customer,
              businessUnitCode: project.businessUnitCode,
              am: matchEmployeeEmail(project.am, employees) || project.am,
              technologyIds: project.technologyIds,
              leaderEmail: project.leaderEmail || "",
              memberEmails: project.memberEmails || [],
            };
            setForm(initialData);
            originalFormRef.current = initialData;
            loadedModifiedAtRef.current = project.modifiedAt;
          } else {
            setError("Không tìm thấy dự án hoặc bạn không có quyền truy cập.");
          }
        } else {
          originalFormRef.current = EMPTY_FORM;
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
      setForm((prev) => {
        const next = { ...prev, [key]: value };
        if (key === "internalCode") {
          next.regenerateInternalCode = false;
        }
        if (key === "businessUnitCode" && value === "Vietlot") {
          next.am = "Vietlot";
        }
        return next;
      });
      setErrors((prev) => ({ ...prev, [key]: "" }));
    },
    [],
  );

  const requestInternalCodeRegeneration = React.useCallback(() => {
    if (!form.businessUnitCode || !form.am) {
      setErrors((prev) => ({
        ...prev,
        internalCode: "Vui lòng chọn BU và AM trước khi sinh lại mã.",
      }));
      return;
    }

    setForm((prev) => ({ ...prev, regenerateInternalCode: true }));
    setErrors((prev) => ({ ...prev, internalCode: "" }));
  }, [form.am, form.businessUnitCode]);

  const cancelInternalCodeRegeneration = React.useCallback(() => {
    setForm((prev) => ({ ...prev, regenerateInternalCode: false }));
  }, []);

  const handleSubmit = React.useCallback(
    async (bypassWarning = false): Promise<IProject | null> => {
      const formatHistoryDate = (value?: string): string => {
        if (!value) return "Trống";
        if (value.includes("/")) return value;
        return convertToVietnameseFormat(value) || value;
      };

      const payload: IProjectInput & { internalCode?: string } = {
        internalCode: form.internalCode?.trim() || "",
        regenerateInternalCode: form.regenerateInternalCode,
        title: form.title,
        description: form.description,
        startDate: form.startDate,
        milestoneId: form.milestoneId,
        currentProgress: form.currentProgress,
        statusId: form.statusId,
        budget: form.budget,
        customer: form.customer,
        businessUnitCode: form.businessUnitCode,
        am: form.am,
        technologyIds: form.technologyIds,
        leaderEmail: form.leaderEmail,
        memberEmails: form.memberEmails,
      };

      // Client-side validate (Inline)
      const newErrors: Record<string, string> = {};
      if (projectId && !payload.regenerateInternalCode && !payload.internalCode?.trim()) newErrors.internalCode = "Mã nội bộ không được để trống khi chỉnh sửa.";
      if (!payload.title?.trim()) newErrors.title = "Tên dự án là bắt buộc.";
      if (!payload.technologyIds || payload.technologyIds.length === 0) newErrors.technologyIds = "Vui lòng chọn ít nhất một công nghệ.";
      if (!payload.milestoneId) newErrors.milestoneId = "Vui lòng chọn giai đoạn dự án.";
      if (!payload.statusId) newErrors.statusId = "Vui lòng chọn kết quả dự án.";
      if (!payload.customer?.trim()) newErrors.customer = "Thông tin khách hàng là bắt buộc.";
      if (!payload.businessUnitCode?.trim()) newErrors.businessUnitCode = "Vui lòng chọn Business Unit.";
      if (!payload.am?.trim()) newErrors.am = "Vui lòng nhập email Account Manager.";

      if (Object.keys(newErrors).length > 0) {
        setErrors(newErrors);
        scrollToFirstError(newErrors);
        return null;
      }

      setSaving(true);

      // Concurrency check
      if (projectId) {
        const currentDb = await repoRef.current.getById(projectId);
        if (currentDb && currentDb.modifiedAt !== loadedModifiedAtRef.current) {
          toast.error("Xung đột dữ liệu: Dự án này vừa được chỉnh sửa bởi người khác. Vui lòng sao lưu thay đổi và tải lại trang.");
          setSaving(false);
          return null;
        }
      }

      // Check removed Manager/UnitManager
      let specialHistoryMsg = "";
      if (projectId && originalFormRef.current) {
        const removedEmails = (originalFormRef.current.memberEmails || []).filter(
          (email) => !form.memberEmails.map((e) => e.toLowerCase()).includes(email.toLowerCase()),
        );
        if (removedEmails.length > 0) {
          const roles = await Promise.all(
            removedEmails.map((email) => deptRepoRef.current.getUserSRMRole(email)),
          );
          const removedManagers = removedEmails.filter(
            (_, idx) => roles[idx] === SRMRole.Manager || roles[idx] === SRMRole.UnitManager,
          );
          if (removedManagers.length > 0) {
            if (!bypassWarning) {
              const nameMap = await deptRepoRef.current.resolveNamesByEmail(new Set(removedManagers));
              const names = removedManagers.map((email) => nameMap[email] || email).join(", ");
              setPendingWarning(`Bạn đang gỡ người quản lý (Trưởng phòng / Lãnh đạo Trung tâm) "${names}" ra khỏi dự án. Bạn có chắc chắn muốn thực hiện thay đổi này?`);
              setSaving(false);
              return null;
            } else {
              const nameMap = await deptRepoRef.current.resolveNamesByEmail(new Set(removedManagers));
              const names = removedManagers.map((email) => nameMap[email] || email).join(", ");
              specialHistoryMsg = `\n• Cảnh báo gỡ quản trị viên: Đã gỡ người quản lý (${names}) ra khỏi dự án.`;
            }
          }
        }
      }

      let result;
      if (projectId) {
        let details = "";
        if (originalFormRef.current) {
          const orig = originalFormRef.current;
          const changes = [];

          const getLabel = (opts: any[], val: any) => opts.find(o => o.id === val || o.code === val)?.title || opts.find(o => o.id === val || o.code === val)?.name || val;
          const getPersons = (emails: string[]) => emails.map(e => personOptions.find(p => p.email === e)?.title || e).join(", ");
          const getTechs = (ids: number[]) => ids.map(id => technologyOptions.find(t => t.id === id)?.title || id).join(", ");

          if (orig.title !== form.title) changes.push(`• Tên dự án: "${orig.title}" ➔ "${form.title}"`);
          if (orig.description !== form.description) changes.push(`• Mô tả: "${orig.description || ''}" ➔ "${form.description || ''}"`);
          if (orig.startDate !== form.startDate) changes.push(`• Ngày bắt đầu: ${formatHistoryDate(orig.startDate)} ➔ ${formatHistoryDate(form.startDate)}`);
          if (orig.milestoneId !== form.milestoneId) changes.push(`• Giai đoạn: ${getLabel(milestoneOptions, orig.milestoneId) || 'Trống'} ➔ ${getLabel(milestoneOptions, form.milestoneId) || 'Trống'}`);
          if (orig.currentProgress !== form.currentProgress) changes.push(`• Tiến độ hiện tại: ${orig.currentProgress || 'Trống'} ➔ ${form.currentProgress || 'Trống'}`);
          if (orig.statusId !== form.statusId) changes.push(`• Kết quả dự án: ${getLabel(statusOptions, orig.statusId) || 'Trống'} ➔ ${getLabel(statusOptions, form.statusId) || 'Trống'}`);
          if (orig.budget !== form.budget) changes.push(`• Ngân sách: ${orig.budget ?? 'Trống'} ➔ ${form.budget ?? 'Trống'}`);
          if (orig.customer !== form.customer) changes.push(`• Khách hàng: "${orig.customer || ''}" ➔ "${form.customer || ''}"`);
          if (orig.businessUnitCode !== form.businessUnitCode) changes.push(`• BU: ${getLabel(buOptions, orig.businessUnitCode) || 'Trống'} ➔ ${getLabel(buOptions, form.businessUnitCode) || 'Trống'}`);
          if (orig.am !== form.am) changes.push(`• AM: ${getLabel(amOptions, orig.am) || 'Trống'} ➔ ${getLabel(amOptions, form.am) || 'Trống'}`);
          if (orig.leaderEmail !== form.leaderEmail) changes.push(`• Phụ trách: ${getPersons(orig.leaderEmail ? [orig.leaderEmail] : []) || 'Trống'} ➔ ${getPersons(form.leaderEmail ? [form.leaderEmail] : []) || 'Trống'}`);

          if (JSON.stringify(orig.memberEmails) !== JSON.stringify(form.memberEmails)) {
            changes.push(`• Thành viên: ${getPersons(orig.memberEmails) || 'Trống'} ➔ ${getPersons(form.memberEmails) || 'Trống'}`);
          }
          if (JSON.stringify(orig.technologyIds) !== JSON.stringify(form.technologyIds)) {
            changes.push(`• Công nghệ: ${getTechs(orig.technologyIds) || 'Trống'} ➔ ${getTechs(form.technologyIds) || 'Trống'}`);
          }

          if (changes.length > 0) {
            details = "Chi tiết cập nhật:\n" + changes.join("\n");
          }
        }

        if (specialHistoryMsg) {
          details = details ? `${details}${specialHistoryMsg}` : `Chi tiết cập nhật:${specialHistoryMsg}`;
        }

        result = await safeAction(
          () => serviceRef.current.update(projectId, payload, currentUserEmail, details),
          "Cập nhật dự án",
        );
      } else {
        result = await safeAction(
          () => serviceRef.current.create(payload, currentUserEmail),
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
    [form, projectId, toast, milestoneOptions, statusOptions, technologyOptions, buOptions, amOptions, personOptions, context],
  );

  return {
    form,
    setField,
    loading,
    saving,
    error,
    errors,
    isSyncedFromPMS,
    milestoneOptions,
    statusOptions,
    technologyOptions,
    buOptions,
    customerOptions,
    personOptions,
    memberOptions,
    amOptions,
    handleSubmit,
    requestInternalCodeRegeneration,
    cancelInternalCodeRegeneration,
    originalForm: originalFormRef.current,
    currentUserRole,
    pendingWarning,
    setPendingWarning,
  };
};





