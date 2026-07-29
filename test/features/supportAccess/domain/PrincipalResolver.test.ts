import { PrincipalResolver } from '../../../../src/features/supportAccess/domain/evaluators/PrincipalResolver';

describe('PrincipalResolver', () => {
  it('should resolve User and M365Group principals correctly', () => {
    const resolver = new PrincipalResolver();
    const userEmail = 'user1@ctin.vn';
    const m365GroupIds = ['group-uuid-1', 'group-uuid-2'];
    
    const principals = resolver.resolvePrincipals(userEmail, m365GroupIds);
    
    expect(principals).toEqual([
      { type: 'User', key: 'user1@ctin.vn', displayName: 'user1@ctin.vn' },
      { type: 'M365Group', key: 'group-uuid-1', displayName: 'Group group-uuid-1' },
      { type: 'M365Group', key: 'group-uuid-2', displayName: 'Group group-uuid-2' }
    ]);
  });

  it('should handle normalized lowercased user emails', () => {
    const resolver = new PrincipalResolver();
    const principals = resolver.resolvePrincipals('USER1@CTIN.VN');
    expect(principals[0].key).toBe('user1@ctin.vn');
  });
});
