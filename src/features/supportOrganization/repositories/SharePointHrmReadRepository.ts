import type { WebPartContext } from "@microsoft/sp-webpart-base";
import DepartmentRepository, { IHrmEmployeeDetail } from "@core/repositories/DepartmentRepository";
import { ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE } from "@config/EnvConfig";
import { IHrmEmployeeSnapshot } from "../domain/models";
import { IHrmReadRepository } from "./IHrmReadRepository";
import HrmCenterDirectoryService from "../services/HrmCenterDirectoryService";

export class SharePointHrmReadRepository implements IHrmReadRepository {
  private deptRepo: DepartmentRepository;
  private directoryService: HrmCenterDirectoryService;

  constructor(
    context: WebPartContext,
    private centerDeptCode: string = ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE || "TK"
  ) {
    this.deptRepo = new DepartmentRepository(context);
    this.directoryService = new HrmCenterDirectoryService();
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
}
