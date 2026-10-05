import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { getHrmEmployeeDisplayName } from "@core/helper/employeeHelper";
import DepartmentRepository, { IHrmEmployeeDetail } from "@core/repositories/DepartmentRepository";
import {
  ENV_DEPAMENTS_TITLES_LIST_TITLE,
  ENV_EMPLOYEES_LIST_TITLE,
  ENV_HRM_TARGET_SITE_URL,
  ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { IDepartmentSPItem } from "@core/repositories";
import { IHrmEmployeeSnapshot } from "../domain/models";
import { HrmPrimaryDepartmentPolicy } from "../domain/policies/HrmPrimaryDepartmentPolicy";
import type { IHrmDepartmentReference } from "../domain/policies/HrmPrimaryDepartmentPolicy";
import { IHrmReadRepository } from "./IHrmReadRepository";
import HrmCenterDirectoryService from "../services/HrmCenterDirectoryService";

interface IEmployeeSourceItem {
  Id: number;
  Title?: string | null;
  Code?: string | null;
  AccountEmail?: string | null;
  Phone?: string | null;
  Account?: {
    EMail?: string | null;
    Email?: string | null;
    Title?: string | null;
  } | null;
  JobTitle?: unknown;
  DepartmentL2?: IEmployeeDepartmentLookup;
  DepartmentL3?: IEmployeeDepartmentLookup;
  WorkLocation?: string | null;
  EmploymentStatus?: string | null;
}

interface IEmployeeDepartmentLookupItem {
  Id?: number | null;
}

type IEmployeeDepartmentLookup =
  | IEmployeeDepartmentLookupItem
  | { results?: IEmployeeDepartmentLookupItem[] };

const DEPARTMENT_SELECT = [
  "Id",
  "Title",
  "Code",
  "ParentDepartment/Id",
  "Members/EMail",
  "Members/Title",
  "Manager/EMail",
  "Manager/Title",
  "DeputyManager/EMail",
  "DeputyManager/Title",
  "Collaborators/EMail",
  "Collaborators/Title",
];

const EMPLOYEE_SELECT = [
  "Id",
  "Title",
  "Code",
  "AccountEmail",
  "Phone",
  "Account/EMail",
  "Account/Title",
  "JobTitle/Id",
  "JobTitle/JobTitle",
  "JobTitle/Title",
  "DepartmentL2/Id",
  "DepartmentL3/Id",
  "WorkLocation",
  "EmploymentStatus",
];

const normalize = (value?: string | null): string => (value || "").trim().toLowerCase();

const getLookupIds = (value?: IEmployeeDepartmentLookup): readonly number[] => {
  if (!value) return [];
  const lookups: readonly IEmployeeDepartmentLookupItem[] = "results" in value
    ? value.results || []
    : [value as IEmployeeDepartmentLookupItem];
  return Array.from(new Set(
    lookups
      .map((lookup) => lookup.Id)
      .filter((id): id is number => Number.isInteger(id)),
  ));
};

const toDepartmentReference = (
  department: IDepartmentSPItem,
): IHrmDepartmentReference => ({
  id: department.Id,
  code: department.Code,
  name: department.Title,
});

const getEmail = (item: IEmployeeSourceItem): string =>
  normalize(item.Account?.EMail || item.Account?.Email || item.AccountEmail);

const getDisplayName = (item: IEmployeeSourceItem, fallback: string): string =>
  getHrmEmployeeDisplayName(item, fallback);

const getJobTitle = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object") return "";

  const record = value as {
    JobTitle?: unknown;
    Title?: unknown;
    results?: unknown;
  };
  if (Array.isArray(record.results)) {
    return record.results
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const result = item as { JobTitle?: unknown; Title?: unknown };
          return typeof result.JobTitle === "string"
            ? result.JobTitle
            : typeof result.Title === "string"
              ? result.Title
              : "";
        }
        return "";
      })
      .filter(Boolean)
      .join(", ")
      .trim();
  }

  if (typeof record.JobTitle === "string") return record.JobTitle.trim();
  if (typeof record.Title === "string") return record.Title.trim();
  return "";
};

const mapEmploymentStatus = (
  value?: string | null,
): IHrmEmployeeSnapshot["employmentStatus"] => {
  switch ((value || "").trim()) {
    case "Thử việc":
    case "Probation":
      return "Probation";
    case "Nghỉ việc":
    case "Resigned":
      return "Resigned";
    case "Nghỉ hưu":
    case "Retired":
      return "Retired";
    case "Nghỉ phép":
    case "Tạm hoãn hợp đồng":
    case "OnLeave":
      return "OnLeave";
    case "Chính thức":
    case "Đang làm việc":
    case "Active":
    default:
      return "Active";
  }
};

export class SharePointHrmReadRepository implements IHrmReadRepository {
  private deptRepo: DepartmentRepository;
  private hrmListRepository: ListRepository;
  private directoryService: HrmCenterDirectoryService;
  private readonly departmentsListTitle: string;
  private readonly employeesListTitle: string;

  constructor(
    context: WebPartContext,
    private centerDeptCode: string = ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE || "TK"
  ) {
    this.deptRepo = new DepartmentRepository(context);
    this.hrmListRepository = new ListRepository(context, ENV_HRM_TARGET_SITE_URL);
    this.directoryService = new HrmCenterDirectoryService();
    this.departmentsListTitle = ENV_DEPAMENTS_TITLES_LIST_TITLE || "LST_Departments";
    this.employeesListTitle = ENV_EMPLOYEES_LIST_TITLE || "LST_Employees";
  }

  public async getAllTssScopeEmployees(): Promise<IHrmEmployeeSnapshot[]> {
    const synchronizedAt = new Date();
    const [departments, employeeItems] = await Promise.all([
      this.hrmListRepository.getAllItems<IDepartmentSPItem>(this.departmentsListTitle, {
        select: DEPARTMENT_SELECT,
        expand: ["ParentDepartment", "Members", "Manager", "DeputyManager", "Collaborators"],
      }),
      this.hrmListRepository.getAllItems<IEmployeeSourceItem>(this.employeesListTitle, {
        select: EMPLOYEE_SELECT,
        expand: ["Account", "JobTitle", "DepartmentL2", "DepartmentL3"],
      }),
    ]);

    const detailsByEmail = new Map<string, IEmployeeSourceItem>();
    employeeItems.forEach((item) => {
      const email = getEmail(item);
      if (email && !detailsByEmail.has(email)) {
        detailsByEmail.set(email, item);
      }
    });

    const centerEmployees = this.directoryService.getCenterEmployees(
      departments,
      this.centerDeptCode,
      synchronizedAt,
    );
    const departmentsById = new Map<number, IHrmDepartmentReference>(
      departments.map((department) => [department.Id, toDepartmentReference(department)]),
    );
    const centerDepartment = departments.find(
      (department) => department.Code?.trim().toUpperCase() === this.centerDeptCode.trim().toUpperCase(),
    );
    if (!centerDepartment) {
      throw new Error(`Configured HRM support center '${this.centerDeptCode}' was not found.`);
    }
    const centerReference = toDepartmentReference(centerDepartment);

    const missingPhoneEmployees: Array<{
      employeeId: string;
      displayName: string;
      hrmEmployeeRecordFound: boolean;
      sourcePhonePresent: false;
      reason: 'LST_EMPLOYEES_PHONE_EMPTY' | 'LST_EMPLOYEES_RECORD_NOT_FOUND_BY_EMAIL';
    }> = [];
    const snapshots = centerEmployees.map((centerEmployee) => {
      const detail = detailsByEmail.get(normalize(centerEmployee.email));
      const resolveDepartments = (value?: IEmployeeDepartmentLookup): readonly IHrmDepartmentReference[] =>
        getLookupIds(value)
          .map((id) => departmentsById.get(id))
          .filter((department): department is IHrmDepartmentReference => Boolean(department));
      const departmentResolution = HrmPrimaryDepartmentPolicy.resolve({
        center: centerReference,
        departmentL2: resolveDepartments(detail?.DepartmentL2),
        departmentL3: resolveDepartments(detail?.DepartmentL3),
      });
      const email = normalize(detail ? getEmail(detail) : centerEmployee.email);
      const workLocation = detail?.WorkLocation?.trim() || "";
      const displayName = detail
        ? getDisplayName(detail, centerEmployee.displayName)
        : centerEmployee.displayName;
      const phone = detail?.Phone?.trim() || undefined;

      if (!phone) {
        missingPhoneEmployees.push({
          employeeId: detail?.Code?.trim() || '',
          displayName,
          hrmEmployeeRecordFound: Boolean(detail),
          sourcePhonePresent: false,
          reason: detail
            ? 'LST_EMPLOYEES_PHONE_EMPTY'
            : 'LST_EMPLOYEES_RECORD_NOT_FOUND_BY_EMAIL',
        });
      }

      return {
        employeeId: detail?.Code?.trim() || "",
        upn: email,
        displayName,
        email,
        phone,
        jobTitle: detail ? getJobTitle(detail.JobTitle) : "",
        departmentId: departmentResolution.department.code,
        departmentName: departmentResolution.department.name,
        departmentResolution: departmentResolution.status,
        ...(departmentResolution.status === 'Ambiguous'
          ? { departmentResolutionMessage: departmentResolution.message }
          : {}),
        employmentStatus: mapEmploymentStatus(detail?.EmploymentStatus),
        workLocation,
        region: this.mapRegion(workLocation),
      };
    });

    console.info(
      '[TSS_EMPLOYEE_PHONE_HRM_SOURCE]',
      JSON.stringify({
        event: 'TSS_EMPLOYEE_PHONE_HRM_SOURCE',
        synchronizedAt: synchronizedAt.toISOString(),
        centerEmployeeCount: centerEmployees.length,
        missingPhoneCount: missingPhoneEmployees.length,
        missingPhoneEmployees,
      }, null, 2),
    );
    return snapshots;
  }

  public async searchHrmEmployees(query: string, departmentId?: string): Promise<IHrmEmployeeSnapshot[]> {
    console.log('[TSS_HRM_LOG] searchHrmEmployees called with params:', JSON.stringify({ query, departmentId, centerDeptCode: this.centerDeptCode }, null, 2));
    try {
      const departments = await this.deptRepo.getAllDepartments();
      console.log('[TSS_HRM_LOG] Fetched LST_Departments count:', departments.length);
      console.log('[TSS_HRM_LOG] LST_Departments list JSON:', JSON.stringify(departments.map(d => ({
        Id: d.Id,
        Title: d.Title,
        Code: d.Code,
        ParentDepartmentId: d.ParentDepartment?.Id,
        Manager: d.Manager,
        DeputyManager: d.DeputyManager,
        Members: d.Members,
        Collaborators: d.Collaborators
      })), null, 2));

      const centerEmployees = this.directoryService.getCenterEmployees(
        departments,
        this.centerDeptCode,
        new Date()
      );
      console.log('[TSS_HRM_LOG] Extracted centerEmployees JSON:', JSON.stringify(centerEmployees, null, 2));

      // Fetch full employee details from LST_Employees (Title, EmployeeCode, JobTitle, WorkLocation)
      let empDetailsMap: Record<string, IHrmEmployeeDetail> = {};
      try {
        empDetailsMap = await this.deptRepo.getAllEmployeeDetails();
        console.log('[TSS_HRM_LOG] Fetched LST_Employees details count:', Object.keys(empDetailsMap).length);
        console.log('[TSS_HRM_LOG] Fetched LST_Employees details map JSON:', JSON.stringify(empDetailsMap, null, 2));
      } catch (err) {
        console.warn('[TSS_HRM_LOG] Could not fetch LST_Employees details, fallback to default values:', err);
      }

      const snapshots: IHrmEmployeeSnapshot[] = centerEmployees.map((emp, idx) => {
        const emailKey = emp.email.toLowerCase().trim();
        const detail = empDetailsMap[emailKey];
        const realEmployeeId = detail?.employeeId || `NV${String(idx + 1).padStart(3, "0")}`;
        const defaultJob = emp.membershipTypes.map(t => {
          switch (t) {
            case 'Manager': return 'Trưởng phòng';
            case 'DeputyManager': return 'Phó phòng';
            case 'Collaborator': return 'Cộng tác viên';
            default: return 'Cán bộ kỹ thuật';
          }
        }).join(', ') || 'Thành viên TTTK';
        const realJobTitle = detail?.jobTitle || defaultJob;

        const rawWorkLoc = detail?.workLocation || '';
        let mappedRegion = 'Bắc';
        if (rawWorkLoc) {
          const loc = rawWorkLoc.toUpperCase();
          if (loc.includes('ĐÀ NẮNG') || loc.includes('TRUNG') || loc.includes('ĐN')) {
            mappedRegion = 'Trung';
          } else if (loc.includes('HỒ CHÍ MINH') || loc.includes('HCM') || loc.includes('NAM')) {
            mappedRegion = 'Nam';
          } else if (loc.includes('HÀ NỘI') || loc.includes('HN') || loc.includes('BẮC')) {
            mappedRegion = 'Bắc';
          }
        }
        console.log(`[TSS_HRM_LOG] Mapping Region for ${emp.email}: raw WorkLocation="${rawWorkLoc}" -> mapped Region="${mappedRegion}"`);

        let mappedStatus: 'Active' | 'OnLeave' | 'Resigned' | 'Retired' | 'Probation' = emp.isInTttk ? 'Active' : 'Resigned';
        const rawStatus = detail?.employmentStatus;
        if (rawStatus === 'Nghỉ việc') {
          mappedStatus = 'Resigned';
        } else if (rawStatus === 'Nghỉ hưu') {
          mappedStatus = 'Retired';
        } else if (rawStatus === 'Thử việc') {
          mappedStatus = 'Probation';
        } else if (rawStatus === 'Đang làm việc') {
          mappedStatus = 'Active';
        }

        return {
          employeeId: realEmployeeId,
          upn: emp.email,
          displayName: detail?.displayName || emp.displayName,
          email: emp.email,
          jobTitle: realJobTitle,
          departmentId: emp.departments[0]?.code || 'TK',
          departmentName: emp.departments[0]?.name || 'Trung tâm TTTK',
          employmentStatus: mappedStatus,
          workLocation: rawWorkLoc,
          region: mappedRegion,
        };
      });

      const q = query ? query.toLowerCase().trim() : '';
      const filtered = snapshots.filter((emp) => {
        const matchesDept = !departmentId || emp.departmentId === departmentId;
        if (!matchesDept) return false;
        if (!q) return true;
        return (
          emp.employeeId.toLowerCase().includes(q) ||
          emp.displayName.toLowerCase().includes(q) ||
          emp.upn.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.departmentName.toLowerCase().includes(q)
        );
      });

      console.log('[TSS_HRM_LOG] Final filtered snapshots JSON:', JSON.stringify(filtered, null, 2));
      return filtered;
    } catch (error) {
      console.error('[TSS_HRM_LOG] Error occurred in searchHrmEmployees:', error);
      console.error('[TSS_HRM_LOG] Error details JSON:', JSON.stringify({
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      }, null, 2));
      throw error;
    }
  }

  public async getHrmEmployeeById(employeeId: string): Promise<IHrmEmployeeSnapshot | null> {
    const all = await this.searchHrmEmployees('');
    return all.find((e) => e.employeeId.toLowerCase() === employeeId.toLowerCase()) || null;
  }

  private mapRegion(workLocation: string): string {
    const location = workLocation.toUpperCase();
    if (location.includes("ĐÀ NẴNG") || location.includes("ĐÀ NẮNG") || location.includes("TRUNG") || location.includes("ĐN")) {
      return "Trung";
    }
    if (location.includes("HỒ CHÍ MINH") || location.includes("HCM") || location.includes("NAM")) {
      return "Nam";
    }
    return "Bắc";
  }
}
