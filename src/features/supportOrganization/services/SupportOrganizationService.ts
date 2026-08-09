import { ITssEmployeeRepository } from '../repositories/ITssEmployeeRepository';
import { ISupportTeamRepository } from '../repositories/ISupportTeamRepository';
import { IHrmReadRepository } from '../repositories/IHrmReadRepository';
import { ISupportTeam, ITeamMember, ITssEmployee, IHrmEmployeeSnapshot } from '../domain/models';
import { TssRole } from '../constants';
import { SinglePrimaryLeaderPolicy } from '../domain/policies/SinglePrimaryLeaderPolicy';
import { ActiveMemberPolicy } from '../domain/policies/ActiveMemberPolicy';
import { DeactivationSafetyPolicy } from '../domain/policies/DeactivationSafetyPolicy';
import { EmployeeRoleResolver } from '../domain/policies/EmployeeRoleResolver';
import { PERMISSION_ACTION_CODES } from '../../supportAccess/constants';
import type { IAdmActionAuthorizer } from '../../supportAccess/services/AdmAccessService';

export type AssignableTeamValidationResult =
  | { isValid: true; teamCode: string }
  | { isValid: false; message: string };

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
      jobTitle: hrmEmp.jobTitle,
      departmentId: hrmEmp.departmentId,
      departmentName: hrmEmp.departmentName,
      isTssAllocated: true,
      tssRole,
      status: 'Active',
      region: hrmEmp.region || 'Bắc',
    });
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
