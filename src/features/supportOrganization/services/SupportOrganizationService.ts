import { ITssEmployeeRepository } from '../repositories/ITssEmployeeRepository';
import { ISupportTeamRepository } from '../repositories/ISupportTeamRepository';
import { IHrmReadRepository } from '../repositories/IHrmReadRepository';
import { ISupportTeam, ITeamMember, ITssEmployee, IHrmEmployeeSnapshot } from '../domain/models';
import { TSS_ROLES, TssRole } from '../constants';
import { SinglePrimaryLeaderPolicy } from '../domain/policies/SinglePrimaryLeaderPolicy';
import { ActiveMemberPolicy } from '../domain/policies/ActiveMemberPolicy';
import { DeactivationSafetyPolicy } from '../domain/policies/DeactivationSafetyPolicy';
import { EmployeeRoleResolver } from '../domain/policies/EmployeeRoleResolver';
import { TssEmployeeSynchronizationPolicy } from '../domain/policies/TssEmployeeSynchronizationPolicy';
import { normalizeEmployeeIdentity } from '../domain/EmployeeIdentity';
import type {
  ITssEmployeeSyncIssue,
  ITssEmployeeSynchronizationResult,
  TssEmployeeSyncOperation,
} from '../domain/models/TssEmployeeSynchronization';
import { PERMISSION_ACTION_CODES } from '../../supportAccess/constants';
import type { IAdmActionAuthorizer } from '../../supportAccess/services/AdmAccessService';

export type AssignableTeamValidationResult =
  | { isValid: true; teamCode: string }
  | { isValid: false; message: string };

interface IMutableSynchronizationResult {
  createdCount: number;
  updatedCount: number;
  deactivatedCount: number;
  skippedCount: number;
  warnings: ITssEmployeeSyncIssue[];
  failures: ITssEmployeeSyncIssue[];
  infos: ITssEmployeeSyncIssue[];
}

export class SupportOrganizationService {
  private tssEmpRepo!: ITssEmployeeRepository;
  private teamRepo!: ISupportTeamRepository;
  private hrmRepo!: IHrmReadRepository;
  private legacyRepo?: any;

  constructor(
    tssEmpRepo: ITssEmployeeRepository | any,
    teamRepo?: ISupportTeamRepository,
    hrmRepo?: IHrmReadRepository,
    private readonly authorizer?: IAdmActionAuthorizer,
  ) {
    if (teamRepo && hrmRepo) {
      this.tssEmpRepo = tssEmpRepo;
      this.teamRepo = teamRepo;
      this.hrmRepo = hrmRepo;
    } else {
      this.legacyRepo = tssEmpRepo;
    }
  }

  // Legacy Phase 1 methods for backwards compatibility with legacy UI/VM
  public async synchronize(actor: any): Promise<any> {
    if (this.legacyRepo && typeof this.legacyRepo.synchronizeDirectory === 'function') {
      return this.legacyRepo.synchronizeDirectory();
    }
    throw new Error('Legacy repository not configured.');
  }

  public async saveStaff(actor: any, draft: any, id?: number): Promise<any> {
    if (this.legacyRepo && typeof this.legacyRepo.saveStaff === 'function') {
      return this.legacyRepo.saveStaff(draft, id);
    }
    throw new Error('Legacy repository not configured.');
  }

  // Phase 2 Domain Service Methods
  public async getAllTssEmployees(): Promise<ITssEmployee[]> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ);
    const employees = await this.tssEmpRepo.getAll();
    const allMembers = this.teamRepo ? await this.teamRepo.getAllMembers() : [];
    const result = employees.map((emp) => ({
      ...emp,
      tssRole: EmployeeRoleResolver.resolveRole(emp, allMembers, []),
    }));

    console.log(
      '[TSS_ROLE_DEBUG] SupportOrganizationService.getAllTssEmployees resolved list:',
      JSON.stringify(
        result.map((e) => ({
          id: e.id,
          employeeId: e.employeeId,
          displayName: e.displayName,
          tssRole: e.tssRole,
          status: e.status,
        })),
        null,
        2
      )
    );

    return result;
  }

  public async searchHrmEmployees(query: string, departmentId?: string): Promise<IHrmEmployeeSnapshot[]> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ);
    return this.hrmRepo.searchHrmEmployees(query, departmentId);
  }

  public async allocateEmployee(hrmEmployeeId: string, tssRole: TssRole): Promise<ITssEmployee> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC);
    const existing = await this.tssEmpRepo.getByEmployeeId(hrmEmployeeId);
    if (existing) {
      return this.tssEmpRepo.update(existing.id, { isTssAllocated: true, tssRole, status: 'Active' });
    }

    const hrmEmp = await this.hrmRepo.getHrmEmployeeById(hrmEmployeeId);
    if (!hrmEmp) throw new Error(`HRM Employee ${hrmEmployeeId} not found.`);

    return this.tssEmpRepo.add({
      employeeId: hrmEmp.employeeId,
      upn: hrmEmp.upn,
      displayName: hrmEmp.displayName,
      email: hrmEmp.email,
      phone: hrmEmp.phone,
      jobTitle: hrmEmp.jobTitle,
      departmentId: hrmEmp.departmentId,
      departmentName: hrmEmp.departmentName,
      isTssAllocated: true,
      tssRole,
      status: 'Active',
      region: hrmEmp.region || 'Bắc',
    });
  }

  public async synchronizeTssEmployees(): Promise<ITssEmployeeSynchronizationResult> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC);

    const [sourceEmployees, existingEmployees] = await Promise.all([
      this.hrmRepo.getAllTssScopeEmployees(),
      this.tssEmpRepo.getAllForSynchronization(),
    ]);
    const plan = TssEmployeeSynchronizationPolicy.buildPlan(sourceEmployees, existingEmployees);
    this.logPhoneSynchronizationDiagnostics(plan.operations);
    const result: IMutableSynchronizationResult = {
      createdCount: 0,
      updatedCount: 0,
      deactivatedCount: 0,
      skippedCount: 0,
      warnings: [],
      failures: [],
      infos: [],
    };

    plan.issues.forEach((issue) => {
      if (issue.kind === 'source-snapshot-unreliable'
        || issue.kind === 'ambiguous-source-department') {
        result.warnings.push(issue);
      } else {
        result.failures.push(issue);
        result.skippedCount += 1;
      }
    });

    let safetyData: Promise<[ISupportTeam[], ITeamMember[]]> | undefined;
    const getSafetyData = (): Promise<[ISupportTeam[], ITeamMember[]]> => {
      if (!safetyData) {
        safetyData = Promise.all([this.teamRepo.getAllTeams(), this.teamRepo.getAllMembers()]);
      }
      return safetyData;
    };

    for (const operation of plan.operations) {
      try {
        await this.applySynchronizationOperation(operation, result, getSafetyData);
      } catch (error) {
        result.failures.push({
          kind: 'persistence-failed',
          employeeId: this.getOperationEmployeeId(operation),
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return result;
  }

  private logPhoneSynchronizationDiagnostics(
    operations: readonly TssEmployeeSyncOperation[],
  ): void {
    const phoneDiagnostics: Array<{
      operation: 'create' | 'update';
      employeeId: string;
      displayName: string;
      sourcePhonePresent: boolean;
      tssPhonePresent: boolean;
      phoneDecision:
        | 'SOURCE_AND_TSS_PHONE_EMPTY'
        | 'SOURCE_PHONE_EMPTY_KEEP_EXISTING_TSS_PHONE'
        | 'WILL_POPULATE_TSS_PHONE_FROM_HRM'
        | 'WILL_UPDATE_TSS_PHONE_FROM_HRM';
    }> = [];

    operations.forEach((operation) => {
      if (operation.kind === 'deactivate') return;

      const sourcePhonePresent = Boolean(operation.source.phone?.trim());
      const tssPhonePresent = operation.kind === 'update'
        ? Boolean(operation.target.phone?.trim())
        : false;
      const phoneDecision = !sourcePhonePresent
        ? tssPhonePresent
          ? 'SOURCE_PHONE_EMPTY_KEEP_EXISTING_TSS_PHONE'
          : 'SOURCE_AND_TSS_PHONE_EMPTY'
        : !tssPhonePresent
          ? 'WILL_POPULATE_TSS_PHONE_FROM_HRM'
          : 'WILL_UPDATE_TSS_PHONE_FROM_HRM';

      if (phoneDecision === 'WILL_UPDATE_TSS_PHONE_FROM_HRM'
        && operation.kind === 'update'
        && operation.source.phone?.trim() === operation.target.phone?.trim()) {
        return;
      }

      phoneDiagnostics.push({
        operation: operation.kind,
        employeeId: operation.source.employeeId,
        displayName: operation.source.displayName,
        sourcePhonePresent,
        tssPhonePresent,
        phoneDecision,
      });
    });

    console.info(
      '[TSS_EMPLOYEE_PHONE_SYNC]',
      JSON.stringify({
        event: 'TSS_EMPLOYEE_PHONE_SYNC',
        totalOperations: operations.length,
        phoneDiagnostics,
      }, null, 2),
    );
  }

  private async applySynchronizationOperation(
    operation: TssEmployeeSyncOperation,
    result: IMutableSynchronizationResult,
    getSafetyData: () => Promise<[ISupportTeam[], ITeamMember[]]>,
  ): Promise<void> {
    if (operation.kind === 'create') {
      await this.tssEmpRepo.add({
        employeeId: operation.source.employeeId,
        upn: operation.source.upn,
        displayName: operation.source.displayName,
        email: operation.source.email,
        phone: operation.source.phone,
        jobTitle: operation.source.jobTitle,
        departmentId: operation.source.departmentId,
        departmentName: operation.source.departmentName,
        isTssAllocated: true,
        tssRole: TSS_ROLES.EMPLOYEE,
        status: 'Active',
        region: operation.source.region || 'Bắc',
      });
      result.createdCount += 1;
      return;
    }

    if (operation.kind === 'deactivate') {
      const wasDeactivated = await this.deactivateForSynchronization(
        operation.target, 
        {}, 
        result, 
        getSafetyData,
        'do không có mặt trong danh sách HRM'
      );
      if (wasDeactivated) {
        result.infos.push({
          kind: 'deactivation-success',
          employeeId: operation.target.employeeId,
          message: `Đã vô hiệu hóa ${operation.target.displayName}: Không có mặt trong danh sách HRM.`,
        });
      }
      return;
    }

    const updates = this.getSourceOwnedUpdates(operation.target, operation.source);
    const hasSourceUpdate = Object.keys(updates).length > 0;

    if (operation.deactivate && operation.target.status !== 'Inactive') {
      const statusLabels: Record<string, string> = {
        Active: 'Đang làm việc',
        Resigned: 'Nghỉ việc',
        Retired: 'Nghỉ hưu',
        OnLeave: 'Tạm hoãn hợp đồng / Nghỉ phép',
        Probation: 'Thử việc'
      };
      const vnStatus = statusLabels[operation.source.employmentStatus] || operation.source.employmentStatus || 'Không xác định';

      const wasDeactivated = await this.deactivateForSynchronization(
        operation.target,
        updates,
        result,
        getSafetyData,
        `do trạng thái trên HRM là "${vnStatus}"`
      );
      if (wasDeactivated) {
        if (hasSourceUpdate) result.updatedCount += 1;

        result.infos.push({
          kind: 'deactivation-success',
          employeeId: operation.target.employeeId,
          message: `Đã vô hiệu hóa ${operation.target.displayName}: Trạng thái trên HRM là "${vnStatus}".`,
        });
      }
      return;
    }

    if (hasSourceUpdate) {
      await this.tssEmpRepo.update(operation.target.id, updates);
      result.updatedCount += 1;
    }
  }

  private async deactivateForSynchronization(
    employee: ITssEmployee,
    sourceUpdates: Partial<ITssEmployee>,
    result: IMutableSynchronizationResult,
    getSafetyData: () => Promise<[ISupportTeam[], ITeamMember[]]>,
    deactivationReason: string,
  ): Promise<boolean> {
    if (employee.status === 'Inactive') {
      if (Object.keys(sourceUpdates).length > 0) {
        await this.tssEmpRepo.update(employee.id, sourceUpdates);
        result.updatedCount += 1;
      }
      return false;
    }

    const [teams, members] = await getSafetyData();
    const safetyCheck = DeactivationSafetyPolicy.canDeactivateEmployee(employee, teams, members);
    if (!safetyCheck.isValid) {
      if (Object.keys(sourceUpdates).length > 0) {
        await this.tssEmpRepo.update(employee.id, sourceUpdates);
        result.updatedCount += 1;
      }
      result.warnings.push({
        kind: 'deactivation-blocked',
        employeeId: employee.employeeId,
        message: `Không thể ngừng hoạt động ${employee.displayName} (${deactivationReason}): ${safetyCheck.errorMessage || 'Không thể vô hiệu hóa nhân sự do ràng buộc đội hỗ trợ.'}`,
      });
      return false;
    }

    await this.tssEmpRepo.update(employee.id, {
      ...sourceUpdates,
      status: 'Inactive',
      isTssAllocated: false,
    });
    result.deactivatedCount += 1;
    return true;
  }

  private getSourceOwnedUpdates(
    target: ITssEmployee,
    source: IHrmEmployeeSnapshot,
  ): Partial<ITssEmployee> {
    const updates: Partial<ITssEmployee> = {};
    if (normalizeEmployeeIdentity(target.employeeId) !== normalizeEmployeeIdentity(source.employeeId)) {
      updates.employeeId = source.employeeId;
    }
    if (target.displayName !== source.displayName) updates.displayName = source.displayName;
    if (normalizeEmployeeIdentity(target.email) !== normalizeEmployeeIdentity(source.email)) {
      updates.email = source.email;
      updates.upn = source.upn;
    }
    const sourcePhone = source.phone?.trim();
    if (sourcePhone && target.phone?.trim() !== sourcePhone) {
      updates.phone = sourcePhone;
    }
    if (target.jobTitle !== source.jobTitle) updates.jobTitle = source.jobTitle;
    if (source.departmentResolution !== 'Ambiguous'
      && target.departmentId !== source.departmentId) {
      updates.departmentId = source.departmentId;
      updates.departmentName = source.departmentName;
    }
    if ((target.region || 'Bắc') !== (source.region || 'Bắc')) {
      updates.region = source.region || 'Bắc';
    }
    return updates;
  }

  private getOperationEmployeeId(operation: TssEmployeeSyncOperation): string {
    return operation.kind === 'create' ? operation.source.employeeId : operation.target.employeeId;
  }

  public async updateEmployeeStatus(employeeId: string, status: 'Active' | 'Inactive'): Promise<ITssEmployee> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC);
    const employees = await this.tssEmpRepo.getAll();
    const emp = employees.find((e) => e.id === employeeId || e.employeeId === employeeId);
    if (!emp) throw new Error(`TSS Employee ${employeeId} not found.`);

    if (status === 'Inactive') {
      const teams = await this.teamRepo.getAllTeams();
      const members = await this.teamRepo.getAllMembers();
      const safetyCheck = DeactivationSafetyPolicy.canDeactivateEmployee(emp, teams, members);
      if (!safetyCheck.isValid) {
        throw new Error(safetyCheck.errorMessage);
      }
    }

    return this.tssEmpRepo.update(emp.id, { status });
  }

  public async getAllTeams(): Promise<ISupportTeam[]> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
    return this.teamRepo.getAllTeams();
  }

  public async validateAssignableTeam(teamCode: string): Promise<AssignableTeamValidationResult> {
    const normalizedCode = (teamCode || '').trim();
    if (!normalizedCode) {
      return {
        isValid: false,
        message: 'Vui lòng chọn một Đội HTKT trong danh sách.',
      };
    }

    try {
      const team = await this.teamRepo.getTeamByCode(normalizedCode);
      const canonicalCode = team?.teamCode?.trim();
      if (!team || team.status !== 'Active' || !canonicalCode) {
        return {
          isValid: false,
          message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
        };
      }

      return { isValid: true, teamCode: canonicalCode };
    } catch {
      return {
        isValid: false,
        message: 'Không thể kiểm tra Đội HTKT lúc này. Vui lòng thử lại.',
      };
    }
  }

  public async getTeamMembers(teamId: string): Promise<ITeamMember[]> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
    return this.teamRepo.getTeamMembers(teamId);
  }

  public async getAllMembers(): Promise<ITeamMember[]> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
    return this.teamRepo.getAllMembers();
  }

  public async createSupportTeam(
    team: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'>,
    members: ITeamMember[]
  ): Promise<ISupportTeam> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
    const allTeams = await this.teamRepo.getAllTeams();
    const existingCode = allTeams.find((t) => t.teamCode.toLowerCase() === team.teamCode.toLowerCase());
    if (existingCode) throw new Error(`Team Code ${team.teamCode} đã tồn tại.`);

    const existingName = allTeams.find((t) => t.teamName.toLowerCase() === team.teamName.toLowerCase());
    if (existingName) throw new Error(`Tên nhóm '${team.teamName}' đã tồn tại.`);

    const leaderCheck = SinglePrimaryLeaderPolicy.validate(members);
    if (!leaderCheck.isValid) throw new Error(leaderCheck.errorMessage);

    const employees = await this.tssEmpRepo.getAll();
    const activeCheck = ActiveMemberPolicy.validate(members, employees);
    if (!activeCheck.isValid) throw new Error(activeCheck.errorMessage);

    const createdTeam = await this.teamRepo.addTeam(team);
    const updatedMembers = members.map((m) => ({ ...m, teamId: createdTeam.id }));
    await this.teamRepo.updateTeamMembers(createdTeam.id, updatedMembers);

    return createdTeam;
  }

  public async updateSupportTeam(
    teamId: string,
    updates: Partial<ISupportTeam>,
    members?: ITeamMember[]
  ): Promise<ISupportTeam> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
    if (updates.teamCode || updates.teamName) {
      const allTeams = await this.teamRepo.getAllTeams();
      if (updates.teamCode) {
        const existingCode = allTeams.find((t) => t.id !== teamId && t.teamCode.toLowerCase() === updates.teamCode!.toLowerCase());
        if (existingCode) throw new Error(`Team Code ${updates.teamCode} đã tồn tại.`);
      }
      if (updates.teamName) {
        const existingName = allTeams.find((t) => t.id !== teamId && t.teamName.toLowerCase() === updates.teamName!.toLowerCase());
        if (existingName) throw new Error(`Tên nhóm '${updates.teamName}' đã tồn tại.`);
      }
    }
    if (members) {
      const leaderCheck = SinglePrimaryLeaderPolicy.validate(members);
      if (!leaderCheck.isValid) throw new Error(leaderCheck.errorMessage);

      const employees = await this.tssEmpRepo.getAll();
      const activeCheck = ActiveMemberPolicy.validate(members, employees);
      if (!activeCheck.isValid) throw new Error(activeCheck.errorMessage);

      await this.teamRepo.updateTeamMembers(teamId, members);
    }

    return this.teamRepo.updateTeam(teamId, updates);
  }
}

export default SupportOrganizationService;
