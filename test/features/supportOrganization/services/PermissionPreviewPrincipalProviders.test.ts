import {
  SupportOrganizationTeamMembershipProvider,
  SupportOrganizationUserDirectoryProvider,
} from '../../../../src/features/supportOrganization/services/PermissionPreviewPrincipalProviders';
import { ITssEmployeeRepository, ISupportTeamRepository } from '../../../../src/features/supportOrganization/repositories';

describe('PermissionPreviewPrincipalProviders', () => {
  it('maps the TSS employee full name and only active support teams', async () => {
    const employeeRepo: Pick<ITssEmployeeRepository, 'getByUpn'> = {
      getByUpn: jest.fn().mockResolvedValue({
        id: '27', employeeId: 'NV027', upn: 'minhnv@ctin.vn', email: 'minhnv@ctin.vn',
        displayName: 'Nguyễn Văn Minh', status: 'Active', isTssAllocated: true,
      }),
    };
    const teamRepo: Pick<ISupportTeamRepository, 'getActiveTeamsByMemberEmail'> = {
      getActiveTeamsByMemberEmail: jest.fn().mockResolvedValue([
        { id: '1', teamCode: 'TEAM_HN', teamName: 'Đội Hà Nội', status: 'Active' },
      ]),
    };
    const directory = new SupportOrganizationUserDirectoryProvider(employeeRepo);
    const membership = new SupportOrganizationTeamMembershipProvider(teamRepo);

    const user = await directory.findByUpn('MINHNV@ctin.vn');
    const teams = await membership.getActiveTeamsForUser(user!);

    expect(user).toMatchObject({ email: 'minhnv@ctin.vn', displayName: 'Nguyễn Văn Minh', status: 'active' });
    expect(teams).toEqual([
      expect.objectContaining({ type: 'SupportTeam', key: 'TEAM_HN', displayName: 'Đội Hà Nội', status: 'active' }),
    ]);
  });

  it('shares concurrent team membership reads without keeping stale results', async () => {
    const getActiveTeamsByMemberEmail = jest.fn().mockResolvedValue([]);
    const membership = new SupportOrganizationTeamMembershipProvider({ getActiveTeamsByMemberEmail });
    const user = { id: '1', email: 'USER@CTIN.VN', displayName: 'User', status: 'active' as const };

    await Promise.all([
      membership.getActiveTeamsForUser(user),
      membership.getActiveTeamsForUser(user),
    ]);
    expect(getActiveTeamsByMemberEmail).toHaveBeenCalledTimes(1);
    expect(getActiveTeamsByMemberEmail).toHaveBeenCalledWith('user@ctin.vn');

    await membership.getActiveTeamsForUser(user);
    expect(getActiveTeamsByMemberEmail).toHaveBeenCalledTimes(2);
  });
});
