import {
  MockPermissionActionRepository,
  MockPermissionSetRepository,
  MockPermissionAssignmentRepository
} from '../../../../src/features/supportAccess/repositories/mock';

describe('Mock Repositories', () => {
  it('should fetch all permission actions and include ticket.read', async () => {
    const repo = new MockPermissionActionRepository();
    const actions = await repo.getActions();
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.some(a => a.actionCode === 'ticket.read')).toBe(true);
  });

  it('should grant ADM_SYS_ADMIN every ADM action in the mock catalog', async () => {
    const repo = new MockPermissionSetRepository();
    const sets = await repo.getPermissionSets();
    const adminSet = sets.find(s => s.permissionSetCode === 'ADM_SYS_ADMIN');

    expect(adminSet?.actionCodes).toEqual([
      'adm.employee.read',
      'adm.employee.sync',
      'adm.team.manage',
      'adm.routing.manage',
      'adm.routing.evaluate',
      'adm.intake_email_exclusion.manage',
      'adm.manage_roles',
      'adm.permission.view',
    ]);
  });

  it('should get permission set by code', async () => {
    const repo = new MockPermissionSetRepository();
    const set = await repo.getPermissionSetByCode('TKT_AGENT');
    expect(set).not.toBeNull();
    expect(set!.permissionSetCode).toBe('TKT_AGENT');
    expect(set!.actionCodes).toContain('ticket.read');
  });

  it('should not hard-code SLA grants in mock permission sets', async () => {
    const repo = new MockPermissionSetRepository();
    const sets = await repo.getPermissionSets();

    expect(sets.flatMap(set => set.actionCodes).some(code => code.startsWith('sla.'))).toBe(false);
  });

  it('should return null for unknown permission set code', async () => {
    const repo = new MockPermissionSetRepository();
    const set = await repo.getPermissionSetByCode('UNKNOWN');
    expect(set).toBeNull();
  });

  it('should filter assignments by principalKeys (normalized lowercase)', async () => {
    const repo = new MockPermissionAssignmentRepository();
    const assignments = await repo.getAssignmentsByPrincipals(['admin@ctin.vn']);
    expect(assignments.length).toBe(1);
    expect(assignments[0].permissionSetCode).toBe('ADM_SYS_ADMIN');
  });

  it('should create and deactivate an assignment', async () => {
    const repo = new MockPermissionAssignmentRepository();
    const newAssignment = await repo.createAssignment({
      principalKey: 'newuser@ctin.vn',
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: 'TKT_AGENT',
      dataScopeJson: JSON.stringify({ scopeType: 'Region', keys: ['MB'] }),
      isActive: true
    });
    expect(newAssignment.id).toBeDefined();

    await repo.deactivateAssignment(newAssignment.id);
    const all = await repo.getAllAssignments();
    const deactivated = all.find(a => String(a.id) === String(newAssignment.id));
    expect(deactivated!.isActive).toBe(false);
  });
});
