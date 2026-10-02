import type {
  IPermissionPreviewPrincipal,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
  ITssUserDirectoryProvider,
} from '../../supportAccess/domain/models';
import type { ISupportTeamRepository, ITssEmployeeRepository } from '../repositories';

export class SupportOrganizationUserDirectoryProvider implements ITssUserDirectoryProvider {
  public constructor(private readonly employeeRepository: Pick<ITssEmployeeRepository, 'getByUpn'>) {}

  public async findByUpn(upn: string): Promise<IPermissionPreviewUser | null> {
    const normalizedUpn = upn.trim().toLowerCase();
    if (!normalizedUpn) {
      return null;
    }

    const employee = await this.employeeRepository.getByUpn(normalizedUpn);
    if (!employee) {
      return null;
    }

    return {
      id: employee.id,
      email: (employee.email || employee.upn || normalizedUpn).trim().toLowerCase(),
      displayName: employee.displayName || employee.email || employee.upn || normalizedUpn,
      status: employee.status === 'Active' ? 'active' : 'inactive',
    };
  }
}

export class SupportOrganizationTeamMembershipProvider implements ISupportTeamMembershipProvider {
  private readonly activeTeamRequests = new Map<string, Promise<IPermissionPreviewPrincipal[]>>();

  public constructor(
    private readonly teamRepository: Pick<ISupportTeamRepository, 'getActiveTeamsByMemberEmail'>
  ) {}

  public async getActiveTeamsForUser(user: IPermissionPreviewUser): Promise<IPermissionPreviewPrincipal[]> {
    const email = user.email.trim().toLowerCase();
    const existing = this.activeTeamRequests.get(email);
    if (existing) return existing;

    const request = this.teamRepository.getActiveTeamsByMemberEmail(email).then((teams) => teams.map((team) => ({
        type: 'SupportTeam' as const,
        key: team.teamCode,
        displayName: team.teamName || team.teamCode,
        status: 'active' as const,
    })));
    this.activeTeamRequests.set(email, request);
    void request.then(
      () => { if (this.activeTeamRequests.get(email) === request) this.activeTeamRequests.delete(email); },
      () => { if (this.activeTeamRequests.get(email) === request) this.activeTeamRequests.delete(email); },
    );
    return request;
  }
}
