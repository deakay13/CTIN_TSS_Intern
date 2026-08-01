import { PrincipalResolver } from '../../../../src/features/supportAccess/domain/evaluators/PrincipalResolver';

describe('PrincipalResolver', () => {
  it('should resolve User and M365Group principals correctly', () => {
    const resolver = new PrincipalResolver();
    const principals = resolver.resolvePrincipals({
      userEmail: 'user1@ctin.vn',
      m365GroupIds: ['group-uuid-1', 'group-uuid-2'],
      supportTeamKeys: [],
    });
    
    expect(principals).toEqual([
      { type: 'User', key: 'user1@ctin.vn', displayName: 'user1@ctin.vn' },
      { type: 'M365Group', key: 'group-uuid-1', displayName: 'group-uuid-1' },
      { type: 'M365Group', key: 'group-uuid-2', displayName: 'group-uuid-2' }
    ]);
  });

  it('should handle normalized lowercased user emails', () => {
    const resolver = new PrincipalResolver();
    const principals = resolver.resolvePrincipals({
      userEmail: 'USER1@CTIN.VN',
      m365GroupIds: [],
      supportTeamKeys: [],
    });
    expect(principals[0].key).toBe('user1@ctin.vn');
  });

  it('resolves User, M365 Group and Support Team principals from caller context', () => {
    const principals = new PrincipalResolver().resolvePrincipals({
      userEmail: 'USER@CTIN.VN',
      m365GroupIds: ['GROUP-1'],
      supportTeamKeys: ['TEAM_A'],
    });
    expect(principals.map((principal) => `${principal.type}:${principal.key}`)).toEqual([
      'User:user@ctin.vn',
      'M365Group:GROUP-1',
      'SupportTeam:TEAM_A',
    ]);
  });
});
