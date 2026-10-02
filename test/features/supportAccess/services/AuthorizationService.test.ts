import { AuthorizationService } from '../../../../src/features/supportAccess/services/AuthorizationService';
import {
  MockPermissionActionRepository,
  MockPermissionSetRepository,
  MockPermissionAssignmentRepository
} from '../../../../src/features/supportAccess/repositories/mock';

describe('AuthorizationService', () => {
  let service: AuthorizationService;
  let actionRepo: MockPermissionActionRepository;
  let setRepo: MockPermissionSetRepository;
  let assignmentRepo: MockPermissionAssignmentRepository;

  beforeEach(() => {
    actionRepo = new MockPermissionActionRepository();
    setRepo = new MockPermissionSetRepository();
    assignmentRepo = new MockPermissionAssignmentRepository();
    service = new AuthorizationService(actionRepo, setRepo, assignmentRepo);
  });

  it('should evaluate all canonical ADM actions assigned to admin@ctin.vn', async () => {
    const effectiveScope = await service.getEffectiveDataScope({
      userEmail: 'admin@ctin.vn',
      m365GroupIds: [],
      supportTeamKeys: [],
    }, 'adm.manage_roles');
    expect(effectiveScope.all).toBe(true);

    const allowed = await service.getEffectiveDataScope({
      userEmail: 'admin@ctin.vn', m365GroupIds: [], supportTeamKeys: [],
    }, 'adm.employee.read');
    expect(allowed.all).toBe(true);
  });

  it('should evaluate effective data scope for agent@ctin.vn with Region scope', async () => {
    const effectiveScope = await service.getEffectiveDataScope({
      userEmail: 'agent@ctin.vn',
      m365GroupIds: [],
      supportTeamKeys: [],
    }, 'ticket.read');
    expect(effectiveScope.isSystemAdmin).toBe(false);
    expect(effectiveScope.keyedScopes.Region).toEqual(['MB', 'MN']);
  });

  it('should deny action for user without assignment', async () => {
    const effectiveScope = await service.getEffectiveDataScope({
      userEmail: 'unknown@ctin.vn',
      m365GroupIds: [],
      supportTeamKeys: [],
    }, 'ticket.read');
    expect(effectiveScope.all).toBe(false);
    expect(effectiveScope.sources).toEqual([]);
  });

  it('should check isEntityAllowed correctly for agent@ctin.vn', async () => {
    const allowed = await service.isResourceAllowed(
      { id: 1, regionKey: 'MB' },
      { userEmail: 'agent@ctin.vn', m365GroupIds: [], supportTeamKeys: [] },
      'ticket.read'
    );
    const denied = await service.isResourceAllowed(
      { id: 2, regionKey: 'MT' },
      { userEmail: 'agent@ctin.vn', m365GroupIds: [], supportTeamKeys: [] },
      'ticket.read'
    );
    expect(allowed).toBe(true);
    expect(denied).toBe(false);
  });

  it('should prevent deactivating the last active SystemAdmin via deactivateAssignment', async () => {
    await expect(service.deactivateAssignment(1)).rejects.toThrow(
      'Không thể xóa hoặc hủy kích hoạt SystemAdmin duy nhất còn lại trong hệ thống (Anti Lock-out Protection)'
    );
  });

  it('should trigger bootstrap fallback if DB has no admins and user is Site Admin', async () => {
    // Create an assignment repo with no admin assignments
    const emptyAssignmentRepo = new MockPermissionAssignmentRepository();
    await emptyAssignmentRepo.deactivateAssignment(1); // deactivate admin assignment

    const bootstrapService = new AuthorizationService(actionRepo, setRepo, emptyAssignmentRepo);
    const scope = await bootstrapService.getEffectiveDataScope(
      {
        userEmail: 'siteadmin@ctin.vn',
        m365GroupIds: [],
        supportTeamKeys: [],
        isSiteAdminFallback: true,
      },
      'adm.manage_roles'
    );

    expect(scope.isSystemAdmin).toBe(true);
    expect(scope.all).toBe(true);
  });

  it('includes an active SupportTeam assignment supplied by principal context', async () => {
    await assignmentRepo.createAssignment({
      principalKey: 'TEAM_A',
      principalType: 'SupportTeam',
      permissionSetId: 2,
      permissionSetCode: 'TKT_AGENT',
      dataScopeJson: '{"scopeType":"Team","keys":["TEAM_A"]}',
      isActive: true,
    });
    const scope = await service.getEffectiveDataScope({
      userEmail: 'member@ctin.vn',
      m365GroupIds: [],
      supportTeamKeys: ['TEAM_A'],
    }, 'ticket.read');
    expect(scope.keyedScopes.Team).toEqual(['TEAM_A']);
  });

  it('shares concurrent RBAC reads without keeping stale results', async () => {
    const allAssignments = jest.spyOn(assignmentRepo, 'getAllAssignments');
    const principalAssignments = jest.spyOn(assignmentRepo, 'getAssignmentsByPrincipals');
    const permissionSets = jest.spyOn(setRepo, 'getPermissionSets');
    const context = { userEmail: 'agent@ctin.vn', m365GroupIds: [], supportTeamKeys: [] };

    await Promise.all([
      service.evaluateActions(context, ['ticket.read']),
      service.evaluateActions(context, ['report.view']),
    ]);

    expect(allAssignments).toHaveBeenCalledTimes(1);
    expect(principalAssignments).toHaveBeenCalledTimes(1);
    expect(permissionSets).toHaveBeenCalledTimes(1);

    await service.evaluateActions(context, ['ticket.read']);
    expect(allAssignments).toHaveBeenCalledTimes(2);
    expect(principalAssignments).toHaveBeenCalledTimes(2);
    expect(permissionSets).toHaveBeenCalledTimes(2);
  });
});
