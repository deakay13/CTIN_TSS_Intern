import {
  AssignableTeamValidationResult,
  SupportOrganizationService,
} from '../../services/SupportOrganizationService';
import { ISupportTeam, ITeamMember, ITssEmployee } from '../../domain/models';
import { ITeamScope } from '../../domain/models/TeamScope';
import { RoutingService } from '../../services/RoutingService';
import { ITeamScopeRepository } from '../../repositories/ITeamScopeRepository';
import { ISupportTeamRepository } from '../../repositories/ISupportTeamRepository';
import { MockTeamScopeRepository } from '../../repositories/MockTeamScopeRepository';
import { TEAM_MEMBER_ROLES } from '../../constants';
import { PERMISSION_ACTION_CODES } from '../../../supportAccess/constants';
import type { IAdmActionAuthorizer } from '../../../supportAccess/services/AdmAccessService';
import type { EmployeeCapabilityService } from '../../services/EmployeeCapabilityService';
import type { IEmployeeCapabilitySnapshot } from '../../domain/models/EmployeeCapability';
import type { ITeamRoutingCoverage } from '../../domain/models/TeamRoutingProfile';
import {
  TeamMemberEligibilityPolicy,
  ITeamMemberEligibilityFilter,
} from '../../domain/policies/TeamMemberEligibilityPolicy';
import { TeamRoutingCoveragePolicy } from '../../domain/policies/TeamRoutingCoveragePolicy';
import { toSupportDataAccessMessage } from '@features/supportCore';

export interface ISupportTeamFormData {
  teamCode: string;
  teamName: string;
  description?: string;
  status: 'Active' | 'Inactive';
  primaryLeaderId: string;
  memberIds: string[];
  backupIds: string[];
}

export class SupportTeamViewModel {
  public teams: ISupportTeam[] = [];
  public selectedTeamId: string | null = null;
  public selectedTeam: ISupportTeam | null = null;
  public teamMembers: ITeamMember[] = [];
  public currentTeamScopes: ITeamScope[] = [];
  public availableEmployees: ITssEmployee[] = [];
  public allMembers: ITeamMember[] = [];
  public capabilitySnapshot: IEmployeeCapabilitySnapshot | undefined;
  public isCapabilityLoading: boolean = false;
  public capabilityErrorMessage: string | undefined = undefined;
  public searchQuery: string = '';
  public statusFilter: string = 'ALL';
  public isEditing: boolean = false;
  public isSaving: boolean = false;
  public isLoading: boolean = false;
  public errorMessage: string | undefined = undefined;
  public teamCodeError: string | undefined = undefined;
  public teamNameError: string | undefined = undefined;
  public primaryLeaderError: string | undefined = undefined;
  public scopeErrorMessage: string | undefined = undefined;
  public successMessage: string | undefined = undefined;

  public formData: ISupportTeamFormData = {
    teamCode: '',
    teamName: '',
    description: '',
    status: 'Active',
    primaryLeaderId: '',
    memberIds: [],
    backupIds: [],
  };

  public routingService: RoutingService;

  constructor(
    public service: SupportOrganizationService,
    routingService?: RoutingService,
    scopeRepo?: ITeamScopeRepository,
    private readonly authorizer?: IAdmActionAuthorizer,
    private readonly capabilityService?: EmployeeCapabilityService,
  ) {
    if (routingService) {
      this.routingService = routingService;
    } else {
      const repo = scopeRepo || new MockTeamScopeRepository();
      const mockTeamRepo: ISupportTeamRepository = {
        getAllTeams: () => service.getAllTeams(),
        getTeamById: async (id: string) => (await service.getAllTeams()).find((t) => t.id === id) || null,
        getTeamByCode: async (code: string) => (await service.getAllTeams()).find((t) => t.teamCode === code) || null,
        addTeam: async (t: any) => t,
        updateTeam: async (id: string, u: any) => u,
        getTeamMembers: (id: string) => service.getTeamMembers(id),
        updateTeamMembers: async (teamId: string, members: ITeamMember[]): Promise<ITeamMember[]> => members,
        getAllMembers: async (): Promise<ITeamMember[]> => [],
        getActiveTeamsByMemberEmail: async () => []
      };
      this.routingService = new RoutingService(repo, mockTeamRepo);
    }
  }

  public async loadData(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = undefined;
    this.capabilityErrorMessage = undefined;
    this.capabilitySnapshot = undefined;
    this.isCapabilityLoading = Boolean(this.capabilityService);
    this.clearValidationErrors();
    try {
      const capabilityPromise = this.capabilityService
        ? this.capabilityService.getSnapshot().catch((error) => {
          this.capabilityErrorMessage = toSupportDataAccessMessage(error, 'Không thể tải ma trận năng lực.', 'Nhóm và năng lực');
          return undefined;
        })
        : Promise.resolve(undefined);
      const [teams, employees, capabilitySnapshot] = await Promise.all([
        this.service.getAllTeams(),
        this.service.getAllTssEmployees(),
        capabilityPromise,
      ]);

      this.teams = teams;
      this.sortTeamsByModifiedDate();
      this.availableEmployees = employees;
      this.capabilitySnapshot = capabilitySnapshot;
      if (typeof this.service.getAllMembers === 'function') {
        this.allMembers = await this.service.getAllMembers();
      }
      if (this.selectedTeamId) {
        await this.selectTeam(this.selectedTeamId);
      }
    } catch (error) {
      this.errorMessage = toSupportDataAccessMessage(error, 'Không thể tải danh sách nhóm hỗ trợ.', 'Nhóm và năng lực');
    } finally {
      this.isLoading = false;
      this.isCapabilityLoading = false;
    }
  }

  public async refreshCapabilities(): Promise<boolean> {
    if (!this.capabilityService) {
      this.capabilitySnapshot = undefined;
      this.capabilityErrorMessage = undefined;
      return true;
    }

    this.isCapabilityLoading = true;
    this.capabilityErrorMessage = undefined;
    try {
      this.capabilitySnapshot = await this.capabilityService.getSnapshot();
      return true;
    } catch (error) {
      this.capabilitySnapshot = undefined;
      this.capabilityErrorMessage = toSupportDataAccessMessage(error, 'Không thể tải ma trận năng lực.', 'Nhóm và năng lực');
      return false;
    } finally {
      this.isCapabilityLoading = false;
    }
  }

  public getEligibleEmployees(filter: ITeamMemberEligibilityFilter = {}): ITssEmployee[] {
    return TeamMemberEligibilityPolicy.filterEmployees(
      this.availableEmployees,
      this.capabilitySnapshot,
      {
        requireCapability: Boolean(this.capabilityService),
        ...filter,
      },
    );
  }

  /** Read-only effective coverage used by the Team Scope tab and routing UI. */
  public getEffectiveRoutingCoverage(): ITeamRoutingCoverage | undefined {
    if (!this.selectedTeam) return undefined;
    return TeamRoutingCoveragePolicy.build(
      this.selectedTeam,
      this.teamMembers,
      this.availableEmployees,
      this.capabilitySnapshot,
    );
  }

  public sortTeamsByModifiedDate(): void {
    this.teams.sort((a, b) => {
      const isActiveA = a.status === 'Active';
      const isActiveB = b.status === 'Active';
      if (isActiveA && !isActiveB) return -1;
      if (!isActiveA && isActiveB) return 1;

      const timeA = a.modifiedDate ? new Date(a.modifiedDate).getTime() : 0;
      const timeB = b.modifiedDate ? new Date(b.modifiedDate).getTime() : 0;
      if (timeB !== timeA) {
        return timeB - timeA;
      }
      return (a.teamName || '').localeCompare(b.teamName || '');
    });
    console.log(
      '[TSS_SUPPORT_TEAMS_SORT_CHECK]',
      JSON.stringify(
        {
          action: 'SUPPORT_TEAMS_SORTED_BY_STATUS_ACTIVE_FIRST_AND_MODIFIED_DATE_DESC',
          timestamp: new Date().toISOString(),
          totalTeams: this.teams.length,
          sortedTeams: this.teams.map((t) => ({
            id: t.id,
            teamCode: t.teamCode,
            teamName: t.teamName,
            status: t.status,
            modifiedDate: t.modifiedDate,
          })),
        },
        null,
        2
      )
    );
  }

  public async selectTeam(teamId: string | null): Promise<void> {
    this.selectedTeamId = teamId;
    this.errorMessage = undefined;
    this.successMessage = undefined;
    this.clearValidationErrors();

    if (!teamId) {
      this.selectedTeam = null;
      this.teamMembers = [];
      this.currentTeamScopes = [];
      this.isEditing = false;
      this.resetFormData();
      return;
    }

    try {
      const team = this.teams.find((t) => t.id === teamId);
      if (team) {
        this.selectedTeam = team;
        this.teamMembers = await this.service.getTeamMembers(team.id);
        await this.loadTeamScopes(team.id);
        this.isEditing = false;

        const primary = this.teamMembers.find((m) => m.roleInTeam === TEAM_MEMBER_ROLES.PRIMARY_LEADER);
        const members = this.teamMembers
          .filter((m) => m.roleInTeam === TEAM_MEMBER_ROLES.MEMBER)
          .map((m) => this.resolveToEmployeeKey(m.employeeId));
        const backups = this.teamMembers
          .filter((m) => m.roleInTeam === TEAM_MEMBER_ROLES.BACKUP)
          .map((m) => this.resolveToEmployeeKey(m.employeeId));

        this.formData = {
          teamCode: team.teamCode,
          teamName: team.teamName,
          description: team.description || '',
          status: team.status,
          primaryLeaderId: primary ? this.resolveToEmployeeKey(primary.employeeId) : '',
          memberIds: members,
          backupIds: backups,
        };
      } else {
        this.selectedTeam = null;
        this.teamMembers = [];
        this.isEditing = false;
        this.resetFormData();
        this.errorMessage = 'Không tìm thấy nhóm hỗ trợ';
      }
    } catch (error) {
      this.errorMessage = toSupportDataAccessMessage(error, 'Không thể tải nhóm hỗ trợ.', 'Nhóm và năng lực');
    }
  }

  private resolveToEmployeeKey(rawId: string): string {
    if (!rawId) return '';
    const match = this.availableEmployees.find(
      (e) =>
        e.employeeId.toLowerCase() === rawId.toLowerCase() ||
        e.id === rawId ||
        e.displayName.toLowerCase() === rawId.toLowerCase() ||
        (e.email && e.email.toLowerCase() === rawId.toLowerCase()) ||
        (e.upn && e.upn.toLowerCase() === rawId.toLowerCase())
    );
    return match ? match.employeeId : rawId;
  }

  public createNewTeam(): void {
    this.selectedTeamId = null;
    this.selectedTeam = null;
    this.teamMembers = [];
    this.currentTeamScopes = [];
    this.isEditing = true;
    this.errorMessage = undefined;
    this.successMessage = undefined;
    this.clearValidationErrors();
    this.resetFormData();
  }

  public resetFormData(): void {
    this.formData = {
      teamCode: '',
      teamName: '',
      description: '',
      status: 'Active',
      primaryLeaderId: '',
      memberIds: [],
      backupIds: [],
    };
  }

  public clearValidationErrors(): void {
    this.teamCodeError = undefined;
    this.teamNameError = undefined;
    this.primaryLeaderError = undefined;
  }

  public setFormData(patch: Partial<ISupportTeamFormData>): void {
    this.formData = { ...this.formData, ...patch };
    // Clear field-specific errors when user modifies the field
    if (patch.teamCode !== undefined) this.teamCodeError = undefined;
    if (patch.teamName !== undefined) this.teamNameError = undefined;
    if (patch.primaryLeaderId !== undefined) this.primaryLeaderError = undefined;

  }

  public setSearchQuery(query: string): void {
    this.searchQuery = query;
  }

  public setStatusFilter(status: string): void {
    this.statusFilter = status;
  }

  public async saveTeam(): Promise<boolean> {
    this.errorMessage = undefined;
    this.successMessage = undefined;
    this.clearValidationErrors();

    let hasValidationError = false;

    if (!this.formData.teamCode.trim()) {
      this.teamCodeError = 'Mã nhóm không được để trống.';
      hasValidationError = true;
    }
    
    if (!this.formData.teamName.trim()) {
      this.teamNameError = 'Tên nhóm không được để trống.';
      hasValidationError = true;
    }

    if (!this.formData.primaryLeaderId) {
      this.primaryLeaderError = 'Vui lòng chọn Trưởng nhóm chính.';
      hasValidationError = true;
    }

    if (this.capabilityService && !this.capabilitySnapshot) {
      this.errorMessage = 'Chưa tải được ma trận năng lực nhân sự. Vui lòng tải lại trước khi lưu nhóm.';
      hasValidationError = true;
    } else if (this.capabilitySnapshot) {
      const eligibleIds = new Set(this.getEligibleEmployees()
        .map((employee) => employee.employeeId));
      const assignedIds = [
        this.formData.primaryLeaderId,
        ...this.formData.memberIds,
        ...this.formData.backupIds,
      ].filter(Boolean);
      const invalidAssignedIds = assignedIds.filter((id) => !eligibleIds.has(id));
      if (invalidAssignedIds.length > 0) {
        this.errorMessage = this.buildIneligibleMembersErrorMessage(invalidAssignedIds);
        hasValidationError = true;
      }
    }

    if (this.formData.teamCode.trim()) {
      const normalizedNewCode = this.formData.teamCode.trim().toLowerCase();
      const isDuplicateCode = this.teams.some(team => 
        (team.teamCode || '').toLowerCase() === normalizedNewCode &&
        team.id !== this.selectedTeamId
      );
      if (isDuplicateCode) {
        this.teamCodeError = `Mã nhóm "${this.formData.teamCode.trim()}" đã tồn tại.`;
        hasValidationError = true;
      }
    }

    const allAssignedIds: string[] = [];
    if (this.formData.primaryLeaderId) {
      allAssignedIds.push(this.formData.primaryLeaderId);
    }
    if (this.formData.memberIds) {
      allAssignedIds.push(...this.formData.memberIds.filter((id) => Boolean(id)));
    }
    if (this.formData.backupIds) {
      allAssignedIds.push(...this.formData.backupIds.filter((id) => Boolean(id)));
    }

    const uniqueIds = new Set(allAssignedIds);
    if (uniqueIds.size < allAssignedIds.length) {
      this.errorMessage = 'Thành viên không được gán trùng lặp ở nhiều vai trò khác nhau trong cùng một nhóm.';
      hasValidationError = true;
    }

    if (hasValidationError) {
      return false;
    }

    this.isSaving = true;

    const members: ITeamMember[] = [];

    if (this.formData.primaryLeaderId) {
      members.push({
        id: '',
        teamId: this.selectedTeamId || '',
        employeeId: this.formData.primaryLeaderId,
        roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
        status: 'Active',
        joinedDate: new Date().toISOString(),
      });
    }

    (this.formData.memberIds || []).forEach((empId) => {
      members.push({
        id: '',
        teamId: this.selectedTeamId || '',
        employeeId: empId,
        roleInTeam: TEAM_MEMBER_ROLES.MEMBER,
        status: 'Active',
        joinedDate: new Date().toISOString(),
      });
    });

    (this.formData.backupIds || []).forEach((empId) => {
      members.push({
        id: '',
        teamId: this.selectedTeamId || '',
        employeeId: empId,
        roleInTeam: TEAM_MEMBER_ROLES.BACKUP,
        status: 'Active',
        joinedDate: new Date().toISOString(),
      });
    });

    try {
      this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE);
      console.log(
        '[TSS_SAVE_TEAM_START]',
        JSON.stringify(
          {
            action: this.selectedTeamId ? 'UPDATE_SUPPORT_TEAM' : 'CREATE_SUPPORT_TEAM',
            timestamp: new Date().toISOString(),
            selectedTeamId: this.selectedTeamId,
            formData: this.formData,
            membersPayload: members,
          },
          null,
          2
        )
      );

      let msg = '';
      let createdResult: ISupportTeam | null = null;

      if (this.selectedTeamId) {
        const updated = await this.service.updateSupportTeam(
          this.selectedTeamId,
          {
            teamCode: this.formData.teamCode,
            teamName: this.formData.teamName,
          description: this.formData.description,
          status: 'Inactive',
        },
          members
        );
        createdResult = this.formData.status === 'Active'
          ? await this.service.updateSupportTeam(updated.id, { status: 'Active' })
          : updated;
        msg = 'Cập nhật nhóm hỗ trợ thành công.';
      } else {
        const created = await this.service.createSupportTeam(
          {
            teamCode: this.formData.teamCode,
            teamName: this.formData.teamName,
            description: this.formData.description,
            status: 'Inactive',
          },
          members
        );
        createdResult = created;
        this.selectedTeamId = created.id;
        if (this.formData.status === 'Active') {
          createdResult = await this.service.updateSupportTeam(created.id, { status: 'Active' });
        }
        msg = 'Tạo mới nhóm hỗ trợ thành công.';
      }

      console.log(
        '[TSS_SAVE_TEAM_SUCCESS]',
        JSON.stringify(
          {
            action: 'SAVE_SUPPORT_TEAM_SUCCESS',
            timestamp: new Date().toISOString(),
            selectedTeamId: this.selectedTeamId,
            resultTeam: createdResult,
            message: msg,
          },
          null,
          2
        )
      );

      await this.loadData();
      this.successMessage = msg;
      this.isEditing = false;
      return true;
    } catch (error) {
      console.error(
        '[TSS_SAVE_TEAM_ERROR]',
        JSON.stringify(
          {
            action: 'SAVE_SUPPORT_TEAM_FAILED',
            timestamp: new Date().toISOString(),
            formData: this.formData,
            membersPayload: members,
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
          },
          null,
          2
        )
      );
      this.errorMessage = toSupportDataAccessMessage(error, 'Không thể lưu nhóm hỗ trợ.', 'Nhóm và năng lực');
      return false;
    } finally {
      this.isSaving = false;
    }
  }

  private buildIneligibleMembersErrorMessage(invalidAssignedIds: string[]): string {
    const seenIds = new Set<string>();
    const missingCodes: string[] = [];
    const inactiveNames: string[] = [];
    const unqualifiedNames: string[] = [];

    for (const rawId of invalidAssignedIds) {
      if (seenIds.has(rawId)) {
        continue;
      }
      seenIds.add(rawId);

      const emp = this.availableEmployees.find(
        (e) => e.employeeId === rawId
      );

      if (!emp) {
        missingCodes.push(rawId);
      } else if (emp.status !== 'Active') {
        const displayName = (emp.displayName || '').trim();
        const code = emp.employeeId;
        inactiveNames.push(displayName ? `${displayName} (${code})` : code);
      } else {
        const displayName = (emp.displayName || '').trim();
        unqualifiedNames.push(displayName || emp.employeeId);
      }
    }

    const errorParts: string[] = [];

    if (unqualifiedNames.length > 0) {
      errorParts.push(
        `Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: ${unqualifiedNames.join(', ')}. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm.`
      );
    }

    if (inactiveNames.length > 0) {
      const prefix = errorParts.length === 0
        ? 'Không thể lưu nhóm vì các nhân sự sau đã ngừng hoạt động: '
        : 'Các nhân sự sau đã ngừng hoạt động: ';
      errorParts.push(
        `${prefix}${inactiveNames.join(', ')}. Vui lòng kiểm tra trạng thái nhân sự hoặc xóa khỏi nhóm.`
      );
    }

    if (missingCodes.length > 0) {
      const prefix = errorParts.length === 0
        ? 'Không thể lưu nhóm vì không tìm thấy nhân sự có mã: '
        : 'Không tìm thấy nhân sự có mã: ';
      errorParts.push(
        `${prefix}${missingCodes.join(', ')}. Vui lòng kiểm tra hoặc chọn lại nhân sự.`
      );
    }

    return errorParts.join(' ');
  }

  public async deactivateTeam(teamId: string): Promise<void> {
    this.isSaving = true;
    this.errorMessage = undefined;
    this.successMessage = undefined;
    try {
      await this.service.updateSupportTeam(teamId, { status: 'Inactive' });
      await this.loadData();
      this.successMessage = 'Đã vô hiệu hóa nhóm hỗ trợ.';
    } catch (error) {
      this.errorMessage = toSupportDataAccessMessage(error, 'Không thể cập nhật nhóm hỗ trợ.', 'Nhóm và năng lực');
    } finally {
      this.isSaving = false;
    }
  }

  public get filteredTeams(): ISupportTeam[] {
    const list = this.teams.filter((t) => {
      if (this.searchQuery && this.searchQuery.trim() !== '') {
        const q = this.searchQuery.trim().toLowerCase();
        const codeMatch = (t.teamCode || '').toLowerCase().includes(q);
        const nameMatch = (t.teamName || '').toLowerCase().includes(q);
        const descMatch = (t.description || '').toLowerCase().includes(q);
        if (!codeMatch && !nameMatch && !descMatch) {
          return false;
        }
      }

      if (this.statusFilter && this.statusFilter !== 'ALL') {
        if (t.status !== this.statusFilter) {
          return false;
        }
      }

      return true;
    });

    return list.sort((a, b) => {
      const isActiveA = a.status === 'Active';
      const isActiveB = b.status === 'Active';
      if (isActiveA && !isActiveB) return -1;
      if (!isActiveA && isActiveB) return 1;

      const timeA = a.modifiedDate ? new Date(a.modifiedDate).getTime() : 0;
      const timeB = b.modifiedDate ? new Date(b.modifiedDate).getTime() : 0;
      if (timeB !== timeA) {
        return timeB - timeA;
      }
      return (a.teamName || '').localeCompare(b.teamName || '');
    });
  }

  public get assignableTeams(): ISupportTeam[] {
    return this.teams.filter(
      (team) => team.status === 'Active' && Boolean(team.teamCode && team.teamCode.trim())
    );
  }

  public validateAssignableTeam(teamCode: string): Promise<AssignableTeamValidationResult> {
    return this.service.validateAssignableTeam(teamCode);
  }

  public async loadTeamScopes(teamId: string): Promise<void> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE);
    if (!teamId) {
      this.currentTeamScopes = [];
      return;
    }
    try {
      this.currentTeamScopes = await this.routingService.getTeamScopes(teamId);
    } catch (error) {
      this.scopeErrorMessage = toSupportDataAccessMessage(error, 'Không thể tải phạm vi nhóm hỗ trợ.', 'Nhóm và năng lực');
    }
  }

  public async saveTeamScope(scope: Omit<ITeamScope, 'id'> & { id?: string }): Promise<ITeamScope> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE);
    this.scopeErrorMessage = undefined;
    try {
      if (scope.scopeType === 'Domain') {
        throw new Error('Không thể tạo hoặc cập nhật phạm vi Lĩnh vực. Lĩnh vực của Ticket được đối chiếu từ Chuyên môn trong ma trận năng lực thành viên.');
      }
      let resultScope: ITeamScope;
      if (scope.id) {
        resultScope = await this.routingService.updateTeamScope(scope.id, scope);
        this.currentTeamScopes = this.currentTeamScopes.map((s) => (s.id === resultScope.id ? resultScope : s));
      } else {
        resultScope = await this.routingService.addTeamScope(scope);
        const existingIdx = this.currentTeamScopes.findIndex((s) => s.id === resultScope.id);
        if (existingIdx >= 0) {
          this.currentTeamScopes[existingIdx] = resultScope;
        } else {
          this.currentTeamScopes = [resultScope, ...this.currentTeamScopes];
        }
      }
      if (this.selectedTeamId) {
        await this.loadTeamScopes(this.selectedTeamId);
      }
      return resultScope;
    } catch (error) {
      const msg = toSupportDataAccessMessage(error, 'Không thể lưu phạm vi nhóm hỗ trợ.', 'Nhóm và năng lực');
      this.scopeErrorMessage = msg;
      throw error;
    }
  }

  public async addTeamScope(scope: Omit<ITeamScope, 'id'> & { id?: string }): Promise<ITeamScope> {
    return this.saveTeamScope(scope);
  }

  public async deleteTeamScope(scopeId: string): Promise<boolean> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE);
    this.scopeErrorMessage = undefined;
    try {
      const scope = this.currentTeamScopes.find((item) => item.id === scopeId);
      if (scope?.scopeType === 'Domain' && scope.isActive && this.selectedTeam?.status === 'Active') {
        throw new Error('Không thể xóa dữ liệu Lĩnh vực cũ khi nhóm đang hoạt động. Phạm vi hiện tại được suy ra từ ma trận năng lực thành viên.');
      }
      const result = await this.routingService.deleteTeamScope(scopeId);
      this.currentTeamScopes = this.currentTeamScopes.filter((s) => s.id !== scopeId);
      if (this.selectedTeamId) {
        await this.loadTeamScopes(this.selectedTeamId);
      }
      return result;
    } catch (error) {
      const msg = toSupportDataAccessMessage(error, 'Không thể xóa phạm vi nhóm hỗ trợ.', 'Nhóm và năng lực');
      this.scopeErrorMessage = msg;
      throw error;
    }
  }

}
