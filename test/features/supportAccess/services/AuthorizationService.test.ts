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

  it('should evaluate effective data scope for admin@ctin.vn as SystemAdmin', async () => {
    const effectiveScope = await service.getEffectiveDataScope('admin@ctin.vn', 'ticket.read');
    expect(effectiveScope.isSystemAdmin).toBe(true);
    expect(effectiveScope.all).toBe(true);
  });

  it('should evaluate effective data scope for agent@ctin.vn with Region scope', async () => {
    const effectiveScope = await service.getEffectiveDataScope('agent@ctin.vn', 'ticket.read');
    expect(effectiveScope.isSystemAdmin).toBe(false);
    expect(effectiveScope.keyedScopes.Region).toEqual(['MB', 'MN']);
  });

  it('should deny action for user without assignment', async () => {
    const effectiveScope = await service.getEffectiveDataScope('unknown@ctin.vn', 'ticket.read');
    expect(effectiveScope.all).toBe(false);
    expect(effectiveScope.sources).toEqual([]);
  });

  it('should check isEntityAllowed correctly for agent@ctin.vn', async () => {
    const allowed = await service.isEntityAllowed(
      { id: 1, region: 'MB' },
      'agent@ctin.vn',
      'ticket.read'
    );
    const denied = await service.isEntityAllowed(
      { id: 2, region: 'MT' },
      'agent@ctin.vn',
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
      'siteadmin@ctin.vn',
      'ticket.read',
      [],
      true // isSiteAdminFallback = true
    );

    expect(scope.isSystemAdmin).toBe(true);
    expect(scope.all).toBe(true);
  });
});
