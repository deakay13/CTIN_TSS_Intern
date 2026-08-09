import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "./ListRepository";
import {
  ENV_HRM_TARGET_SITE_URL,
  ENV_DEPAMENTS_TITLES_LIST_TITLE,
  ENV_EMPLOYEES_LIST_TITLE,
} from "@config/EnvConfig";
import { createLogger } from "@core/helper";

const logger = createLogger("DepartmentRepository[core]");

// ── Enums ─────────────────────────────────────────────────────────────────────

/**
 * TSS system-wide roles.
 * Viewer is intentionally excluded — features detect it via their own config list.
 */
export enum TSSRole {
  Manager = "Manager",
  UnitManager = "UnitManager",
  Employee = "Employee",
}

// ── Interfaces ────────────────────────────────────────────────────────────────

export interface IDepartmentSPItem {
  Id: number;
  Title: string;
  Code: string;
  ParentDepartment?: { Id: number };
  Members?: { results?: { EMail: string; Title?: string }[] };
  Manager?: { results?: { EMail: string; Title?: string }[] };
  DeputyManager?: { results?: { EMail: string; Title?: string }[] };
  Collaborators?: { results?: { EMail: string; Title?: string }[] };
}

export interface IEmployeeSPItem {
  Id: number;
  Title?: string | null;
  AccountEmail?: string | null;
  Email?: string | null;
  Account?: {
    Id?: number;
    EMail?: string | null;
    Email?: string | null;
    Title?: string | null;
  } | null;
  DepartmentL2?: { Id?: number; Title?: string; } | { results?: { Id?: number; Title?: string }[] };
  DepartmentL3?: { Id?: number; Title?: string; } | { results?: { Id?: number; Title?: string }[] };
  EmploymentStatus?: string;
}

export interface IHrmEmployeeDetail {
  employeeId?: string;
  displayName: string;
  jobTitle?: string;
  workLocation?: string;
  employmentStatus?: string;
}

interface IEmployeeOptionItem {
  id: number;
  name: string;
  email: string;
  departmentL2Ids: number[];
  departmentL3Ids: number[];
  employmentStatus?: string;
}

export interface IEmployeeProfile {
  name: string;
  email: string;
  jobTitle?: string;
  deptLevel1?: string;
  deptLevel2?: string;
  deptCode?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Trích xuất danh sách email từ SharePoint People/Group field.
 *
 * SharePoint REST API có thể trả về 2 format:
 *  - Multi-select hoặc nhiều người: { results: [{ EMail, Title }] }
 *  - Single person:                 { Id, EMail, Title }   ← KHÔNG có results!
 */
function extractEmailArray(field: any): string[] {
  if (!field) return [];
  // format 1: { results: [...] }
  if (Array.isArray(field.results)) {
    return field.results
      .map((u: any) => u.EMail?.toLowerCase())
      .filter(Boolean);
  }
  // format 2: direct array (unlikely but defensive)
  if (Array.isArray(field)) {
    return (field as any[])
      .map((u: any) => u.EMail?.toLowerCase())
      .filter(Boolean);
  }
  // format 3: single person { Id, EMail, Title }
  if (field.EMail) {
    return [field.EMail.toLowerCase()];
  }
  return [];
}

function hasEmail(field: any, email: string): boolean {
  return extractEmailArray(field).includes(email);
}

function normalizeEmail(value?: string | null): string {
  return (value || "").trim().toLowerCase();
}

function extractPersonEmail(field: any): string {
  if (!field) return "";
  if (Array.isArray(field.results)) {
    return normalizeEmail(field.results[0]?.EMail || field.results[0]?.Email);
  }
  if (Array.isArray(field)) {
    return normalizeEmail(field[0]?.EMail || field[0]?.Email);
  }
  return normalizeEmail(field.EMail || field.Email);
}

function extractPersonTitle(field: any): string {
  if (!field) return "";
  if (Array.isArray(field.results)) {
    return field.results[0]?.Title || "";
  }
  if (Array.isArray(field)) {
    return field[0]?.Title || "";
  }
  return field.Title || "";
}

function getEmployeeEmail(item: IEmployeeSPItem): string {
  return extractPersonEmail(item.Account) || normalizeEmail(item.AccountEmail || item.Email);
}

function getEmployeeName(item: IEmployeeSPItem, fallbackEmail = ""): string {
  return item.Title?.trim() || extractPersonTitle(item.Account) || fallbackEmail;
}

function extractJobTitle(field: any): string {
  if (!field) return "";
  if (typeof field === "string") return field.trim();
  if (typeof field === "object") {
    const titleVal = field.JobTitle || field.Title;
    if (typeof titleVal === "string" && titleVal.trim()) return titleVal.trim();
    if (Array.isArray(field)) {
      return field.map(f => typeof f === "string" ? f : (f?.JobTitle || f?.Title)).filter(Boolean).join(", ");
    }
    if (Array.isArray(field.results)) {
      return field.results.map((f: any) => typeof f === "string" ? f : (f?.JobTitle || f?.Title)).filter(Boolean).join(", ");
    }
  }
  return "";
}

function extractLookupIds(field: any): number[] {
  if (!field) return [];
  if (Array.isArray(field.results)) {
    return field.results
      .map((item: any) => Number(item?.Id))
      .filter((id: number) => Number.isFinite(id) && id > 0);
  }
  if (Array.isArray(field)) {
    return field
      .map((item: any) => Number(item?.Id))
      .filter((id: number) => Number.isFinite(id) && id > 0);
  }
  const id = Number(field.Id ?? field.id);
  return Number.isFinite(id) && id > 0 ? [id] : [];
}


// ── Repository ────────────────────────────────────────────────────────────────

export default class DepartmentRepository extends ListRepository {
  protected readonly deptListTitle: string;
  protected readonly empListTitle: string;

  /**
   * Global cache shared across ALL instances.
   * Prevents redundant LST_Departments calls when multiple components
   * create their own DepartmentRepository (currently 15 places).
   */
  private static globalDeptCache: IDepartmentSPItem[] | null = null;
  private static globalDeptInflight: Promise<IDepartmentSPItem[]> | null = null;
  private static globalEmpNamesCache: Record<string, string> | null = null;
  private static globalEmpNamesInflight: Promise<Record<string, string>> | null = null;
  private static globalAllEmployeesCache: IEmployeeOptionItem[] | null = null;
  private static globalAllEmployeesInflight: Promise<IEmployeeOptionItem[]> | null = null;

  /**
   * Center dept code. Manager/DeputyManager of this dept → TSSRole.Manager.
   * Child depts (ParentDepartment.Id === center.Id) → TSSRole.UnitManager.
   */
  protected readonly centerDeptCode: string;

  constructor(context: WebPartContext, centerDeptCode = "TVGP") {
    super(context, ENV_HRM_TARGET_SITE_URL);
    this.deptListTitle = ENV_DEPAMENTS_TITLES_LIST_TITLE || "LST_Departments";
    this.empListTitle = ENV_EMPLOYEES_LIST_TITLE || "LST_Employees";
    this.centerDeptCode = centerDeptCode.toUpperCase();
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  public static clearCache(): void {
    DepartmentRepository.globalDeptCache = null;
    DepartmentRepository.globalDeptInflight = null;
    DepartmentRepository.globalEmpNamesCache = null;
    DepartmentRepository.globalEmpNamesInflight = null;
    DepartmentRepository.globalAllEmployeesCache = null;
    DepartmentRepository.globalAllEmployeesInflight = null;
  }

  public async getAllDepartments(): Promise<IDepartmentSPItem[]> {
    // Return from global cache if available
    if (DepartmentRepository.globalDeptCache) return DepartmentRepository.globalDeptCache;

    // If another instance is already fetching, await the same promise (dedup)
    if (DepartmentRepository.globalDeptInflight) return DepartmentRepository.globalDeptInflight;

    DepartmentRepository.globalDeptInflight = this.fetchAllDepartments();
    try {
      const result = await DepartmentRepository.globalDeptInflight;
      return result;
    } finally {
      DepartmentRepository.globalDeptInflight = null;
    }
  }

  private async fetchAllDepartments(): Promise<IDepartmentSPItem[]> {
    try {
      const items = await this.getAllItems<IDepartmentSPItem>(this.deptListTitle, {
        select: [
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
        ],
        expand: ["ParentDepartment", "Members", "Manager", "DeputyManager", "Collaborators"],
      });
      DepartmentRepository.globalDeptCache = items as IDepartmentSPItem[];
      logger.table({
        label: "getAllDepartments",
        total: DepartmentRepository.globalDeptCache.length,
        codes: DepartmentRepository.globalDeptCache.map((d) => d.Code),
      });
      return DepartmentRepository.globalDeptCache;
    } catch (err) {
      logger.error("getAllDepartments error:", err);
      throw new Error("Lỗi kết nối tới hệ thống HRM gốc (LST_Departments). Vui lòng kiểm tra lại đường truyền hoặc phân quyền.");
    }
  }

  public async getEmailsByDeptCode(deptCode: string): Promise<string[]> {
    if (!deptCode) return [];
    const depts = await this.getAllDepartments();
    const normalizedDeptCode = deptCode.trim().toUpperCase();
    const matchedDepts = depts.filter((d) => d.Code?.trim().toUpperCase() === normalizedDeptCode);
    if (matchedDepts.length === 0) return [];
    
    const emails = new Set<string>();
    const addEmails = (field: any) => {
      extractEmailArray(field).forEach((e) => emails.add(e));
    };
    
    matchedDepts.forEach((dept) => {
      addEmails(dept.Manager);
      addEmails(dept.DeputyManager);
      addEmails(dept.Members);
      addEmails(dept.Collaborators);
    });
    
    return Array.from(emails);
  }

  public async getAllEmployeeNames(): Promise<Record<string, string>> {
    const details = await this.getAllEmployeeDetails();
    const map: Record<string, string> = {};
    for (const [email, detail] of Object.entries(details)) {
      map[email] = detail.displayName;
    }
    return map;
  }

  private static globalEmpDetailsCache: Record<string, IHrmEmployeeDetail> | null = null;

  public async getAllEmployeeDetails(): Promise<Record<string, IHrmEmployeeDetail>> {
    if (DepartmentRepository.globalEmpDetailsCache) return DepartmentRepository.globalEmpDetailsCache;
    try {
      const items = await this.getAllItems<any>(this.empListTitle, {
        select: [
          "Id",
          "Title",
          "Code",
          "AccountEmail",
          "Account/EMail",
          "Account/Title",
          "JobTitle/Id",
          "JobTitle/JobTitle",
          "JobTitle/Title",
          "WorkLocation",
          "EmploymentStatus",
        ],
        expand: ["Account", "JobTitle"],
      });
      console.log('[TSS_HRM_LOG] fetchAllEmployeeDetails LST_Employees raw items count:', items.length);
      console.log('[TSS_HRM_LOG] fetchAllEmployeeDetails LST_Employees sample JSON:', JSON.stringify(items.slice(0, 5), null, 2));

      const map: Record<string, IHrmEmployeeDetail> = {};
      for (const item of items) {
        const email = getEmployeeEmail(item);
        if (email) {
          const empCode = typeof item.Code === "string" && item.Code.trim() ? item.Code.trim() : (item.Code ? String(item.Code) : undefined);
          const jobTitleStr = extractJobTitle(item.JobTitle);
          const workLocStr = typeof item.WorkLocation === "string" && item.WorkLocation.trim() ? item.WorkLocation.trim() : undefined;
          map[email] = {
            employeeId: empCode,
            displayName: getEmployeeName(item, email),
            jobTitle: jobTitleStr || undefined,
            workLocation: workLocStr,
            employmentStatus: item.EmploymentStatus,
          };
        }
      }
      console.log('[TSS_HRM_LOG] fetchAllEmployeeDetails resolved map JSON:', JSON.stringify(map, null, 2));
      DepartmentRepository.globalEmpDetailsCache = map;
      return map;
    } catch (err) {
      logger.error("getAllEmployeeDetails error:", err);
      return {};
    }
  }

  public async getAllEmployees(): Promise<IEmployeeOptionItem[]> {
    if (DepartmentRepository.globalAllEmployeesCache) return DepartmentRepository.globalAllEmployeesCache;
    if (DepartmentRepository.globalAllEmployeesInflight) return DepartmentRepository.globalAllEmployeesInflight;

    DepartmentRepository.globalAllEmployeesInflight = this.fetchAllEmployees();
    try {
      return await DepartmentRepository.globalAllEmployeesInflight;
    } finally {
      DepartmentRepository.globalAllEmployeesInflight = null;
    }
  }

  private async fetchAllEmployees(): Promise<IEmployeeOptionItem[]> {
    try {
      const items = await this.getAllItems<IEmployeeSPItem>(this.empListTitle, {
        select: [
          "Id",
          "Title",
          "AccountEmail",
          "Account/EMail",
          "Account/Title",
          "DepartmentL2/Id",
          "DepartmentL3/Id",
          "EmploymentStatus",
        ],
        expand: ["Account", "DepartmentL2", "DepartmentL3"],
        orderBy: [{ field: "Title", ascending: true }],
      });
      
      const seen = new Set<string>();
      const result: IEmployeeOptionItem[] = [];
      
      for (const i of items) {
        const rawEmail = getEmployeeEmail(i);
        if (!rawEmail) continue;
        const normalized = rawEmail.trim().toLowerCase();
        if (!seen.has(normalized)) {
          const departmentL2Ids = Array.from(new Set(extractLookupIds(i.DepartmentL2)));
          const departmentL3Ids = Array.from(new Set(extractLookupIds(i.DepartmentL3)));
          seen.add(normalized);
          result.push({
            id: i.Id,
            name: getEmployeeName(i, rawEmail),
            email: rawEmail,
            departmentL2Ids,
            departmentL3Ids,
            employmentStatus: i.EmploymentStatus,
          });
        }
      }
      
      DepartmentRepository.globalAllEmployeesCache = result;
      return result;
    } catch (err) {
      logger.error("getAllEmployees error:", err);
      throw new Error("Không thể tải danh sách nhân viên từ HRM. Vui lòng thử lại sau.");
    }
  }

  public async getEmployeeProfile(
    email: string,
  ): Promise<IEmployeeProfile | null> {
    if (!email) return null;
    try {
      const allDepts = await this.getAllDepartments();
      const employees = await this.getAllItems<IEmployeeSPItem>(this.empListTitle, {
        select: ["Title", "AccountEmail", "Account/EMail", "Account/Title"],
        expand: ["Account"],
      });

      const normalizedEmail = normalizeEmail(email);
      const employee = employees.find((item: any) => getEmployeeEmail(item) === normalizedEmail);
      const displayName = employee ? getEmployeeName(employee, normalizedEmail) : email.split("@")[0];
      const profile: IEmployeeProfile = { name: displayName, email: normalizedEmail };

      // Tìm TẤT CẢ dept mà user xuất hiện
      const matchingDepts = allDepts.filter(
        (d) =>
          hasEmail(d.Manager, normalizedEmail) ||
          hasEmail(d.DeputyManager, normalizedEmail) ||
          hasEmail(d.Members, normalizedEmail) ||
          hasEmail(d.Collaborators, normalizedEmail),
      );

      // Ưu tiên phòng con (có ParentDepartment) hơn center (TVGP)
      // Vì TVGP.Members chứa tất cả nhân viên → find() luôn match TVGP trước → sai scope
      const userDept =
        matchingDepts.find((d) => !!d.ParentDepartment?.Id) ||
        matchingDepts[0] ||
        undefined;

      if (userDept) {
        profile.deptCode = userDept.Code;
        if (userDept.ParentDepartment?.Id) {
          const parent = allDepts.find(
            (d) => d.Id === userDept.ParentDepartment?.Id,
          );
          if (parent) {
            profile.deptLevel1 = parent.Title;
            profile.deptLevel2 = userDept.Title;
          } else {
            profile.deptLevel1 = userDept.Title;
          }
        } else {
          profile.deptLevel1 = userDept.Title;
        }
      }

      return profile;
    } catch (err) {
      logger.error("getEmployeeProfile error:", err);
      throw new Error(`Không thể lấy thông tin hồ sơ của nhân viên ${email} từ HRM.`);
    }
  }

  public async resolveNamesByEmail(
    emails: Set<string>,
  ): Promise<Record<string, string>> {
    if (emails.size === 0) return {};
    try {
      const emailList = Array.from(emails);
      const requestedEmails = new Set(emailList.map((email) => normalizeEmail(email)));
      const items = await this.getAllItems<IEmployeeSPItem>(this.empListTitle, {
        select: ["AccountEmail", "Title", "Account/EMail", "Account/Title"],
        expand: ["Account"],
      });
      const map: Record<string, string> = {};
      for (const item of items) {
        const itemEmail = getEmployeeEmail(item);
        if (itemEmail && requestedEmails.has(itemEmail)) {
          map[itemEmail] = getEmployeeName(item, itemEmail);
        }
      }
      return map;
    } catch (err) {
      logger.error("resolveNamesByEmail error:", err);
      throw new Error("Lỗi phân giải tên nhân viên từ hệ thống HRM.");
    }
  }

  /**
   * Kiểm tra user có thuộc TVGP (center dept hoặc phòng con) hay không.
   * Dùng để gate access vào các module yêu cầu membership TVGP.
   */
  public async isMemberOfCenter(email: string): Promise<boolean> {
    if (!email) return false;
    const normalizedEmail = email.toLowerCase();
    try {
      const allDepts = await this.getAllDepartments();
      const centerDept = allDepts.find(
        (d) => d.Code?.toUpperCase() === this.centerDeptCode,
      );
      if (!centerDept) return false;

      // Center + tất cả phòng con trực thuộc
      const centerTree = [
        centerDept,
        ...allDepts.filter((d) => d.ParentDepartment?.Id === centerDept.Id),
      ];

      return centerTree.some(
        (d) =>
          hasEmail(d.Manager, normalizedEmail) ||
          hasEmail(d.DeputyManager, normalizedEmail) ||
          hasEmail(d.Members, normalizedEmail) ||
          hasEmail(d.Collaborators, normalizedEmail),
      );
    } catch (err) {
      logger.error("isMemberOfCenter error:", err);
      return false;
    }
  }

  /**
   * Lấy toàn bộ email của nhân viên thuộc TVGP và phòng con.
   * Dùng cho people picker khi Manager tạo/sửa dự án.
   */
  public async getCenterEmails(): Promise<string[]> {
    try {
      const allDepts = await this.getAllDepartments();
      const centerDept = allDepts.find(
        (d) => d.Code?.toUpperCase() === this.centerDeptCode,
      );
      if (!centerDept) return [];

      const centerTree = [
        centerDept,
        ...allDepts.filter((d) => d.ParentDepartment?.Id === centerDept.Id),
      ];

      const emails = new Set<string>();
      for (const dept of centerTree) {
        extractEmailArray(dept.Manager).forEach((e) => emails.add(e));
        extractEmailArray(dept.DeputyManager).forEach((e) => emails.add(e));
        extractEmailArray(dept.Members).forEach((e) => emails.add(e));
        extractEmailArray(dept.Collaborators).forEach((e) => emails.add(e));
      }
      return Array.from(emails);
    } catch (err) {
      logger.error("getCenterEmails error:", err);
      return [];
    }
  }

  /**
   * Resolve TSS system role for a given user email.
   *
   * - Manager    = Manager/DeputyManager of center dept (TVGP)
   * - UnitManager = Manager/DeputyManager of any direct child dept of center
   * - Employee   = everyone else
   *
   * Viewer is NOT resolved here — features must handle it via their own config.
   */
  public async getUserTSSRole(email: string): Promise<TSSRole> {
    if (!email) return TSSRole.Employee;
    const normalizedEmail = email.toLowerCase();

    try {
      const allDepts = await this.getAllDepartments();

      // Find center dept
      const centerDept = allDepts.find(
        (d) => d.Code?.toUpperCase() === this.centerDeptCode,
      );

      if (!centerDept) {
        logger.warn(
          `[getUserTSSRole] Center dept "${this.centerDeptCode}" not found.`,
        );
        throw new Error(`Không tìm thấy trung tâm gốc "${this.centerDeptCode}" trên HRM để phân quyền.`);
      }

      // ── Manager: CHỈ cột Manager của TVGP ─────────────────────────────────
      if (hasEmail(centerDept.Manager, normalizedEmail)) {
        return TSSRole.Manager;
      }

      // ── Manager: DeputyManager của TVGP ─────────────────────────────────
      // DeputyManager TVGP có quyền ngang Manager TVGP
      if (hasEmail(centerDept.DeputyManager, normalizedEmail)) {
        return TSSRole.Manager;
      }

      // ── UnitManager: Manager/DeputyManager của dept con của TVGP ───────────
      const childDepts = allDepts.filter(
        (d) => d.ParentDepartment?.Id === centerDept.Id,
      );
      const isUnitManager = childDepts.some(
        (d) =>
          hasEmail(d.Manager, normalizedEmail) ||
          hasEmail(d.DeputyManager, normalizedEmail),
      );
      if (isUnitManager) return TSSRole.UnitManager;

      return TSSRole.Employee;
    } catch (err) {
      logger.error("getUserTSSRole error:", err);
      throw new Error("Không thể xác thực quyền hạn TSSRole do mất kết nối với hệ thống HRM.");
    }
  }
}
