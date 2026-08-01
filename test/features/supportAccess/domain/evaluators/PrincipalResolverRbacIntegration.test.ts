import { PrincipalResolver } from '../../../../../src/features/supportAccess/domain/evaluators/PrincipalResolver';

describe('PrincipalResolver RBAC contract for SupportTeam', () => {
  it('uses explicit support team keys supplied by the caller', () => {
    const principals = new PrincipalResolver().resolvePrincipals({
      userEmail: 'lead.hn@ctin.vn',
      m365GroupIds: [],
      supportTeamKeys: ['TEAM_NET_HN'],
    });

    expect(principals.map((principal) => `${principal.type}:${principal.key}`)).toEqual([
      'User:lead.hn@ctin.vn',
      'SupportTeam:TEAM_NET_HN',
    ]);
  });
});
