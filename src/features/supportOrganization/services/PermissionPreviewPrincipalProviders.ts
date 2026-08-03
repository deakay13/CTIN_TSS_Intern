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
  public constructor(
    private readonly teamRepository: Pick<ISupportTeamRepository, 'getActiveTeamsByMemberEmail'>
  ) {}

  public async getActiveTeamsForUser(user: IPermissionPreviewUser): Promise<IPermissionPreviewPrincipal[]> {
    const teams = await this.teamRepository.getActiveTeamsByMemberEmail(user.email);
    return teams.map((team) => ({
      type: 'SupportTeam',
      key: team.teamCode,
      displayName: team.teamName || team.teamCode,
      status: 'active',
    }));
  }
}
