import { PermissionAssignmentViewModel } from '../../../../src/features/supportAccess/ui/viewmodels/PermissionAssignmentViewModel';
import { MockPermissionAssignmentRepository } from '../../../../src/features/supportAccess/repositories/mock/MockPermissionAssignmentRepository';
import { MockPermissionSetRepository } from '../../../../src/features/supportAccess/repositories/mock/MockPermissionSetRepository';
import { MockPermissionActionRepository } from '../../../../src/features/supportAccess/repositories/mock/MockPermissionActionRepository';
import { AuthorizationService } from '../../../../src/features/supportAccess/services/AuthorizationService';
import { SYSTEM_ADMIN_SET_CODE } from '../../../../src/features/supportAccess/constants';

describe('PermissionAssignmentViewModel', () => {
  let assignRepo: MockPermissionAssignmentRepository;
  let setRepo: MockPermissionSetRepository;
  let actionRepo: MockPermissionActionRepository;
  let authService: AuthorizationService;
  let vm: PermissionAssignmentViewModel;

  beforeEach(() => {
    assignRepo = new MockPermissionAssignmentRepository();
    setRepo = new MockPermissionSetRepository();
    actionRepo = new MockPermissionActionRepository();
    authService = new AuthorizationService(actionRepo, setRepo, assignRepo);
    vm = new PermissionAssignmentViewModel(assignRepo, setRepo, authService);
  });

  test('loadData loads assignments and permission sets', async () => {
    await vm.loadData();
    expect(vm.assignments.length).toBeGreaterThan(0);
    expect(vm.permissionSets.length).toBeGreaterThan(0);
    expect(vm.isLoading).toBe(false);
  });

  test('createAssignment adds a new assignment', async () => {
    await vm.loadData();
    const initialCount = vm.assignments.length;

    const success = await vm.createAssignment({
      principalKey: 'testuser@ctin.vn',
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    });

    expect(success).toBe(true);
    expect(vm.assignments.length).toBe(initialCount + 1);
    expect(vm.assignments[0].principalKey).toBe('testuser@ctin.vn');
    expect(vm.successMessage).toContain('Đã tạo gán quyền thành công');
  });

  test('deactivateAssignment deactivates a non-admin assignment', async () => {
    await vm.loadData();

    // Create a dummy assignment first
    await vm.createAssignment({
      principalKey: 'tempuser@ctin.vn',
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    });

    const target = vm.assignments[0];
    const ok = await vm.deactivateAssignment(target.id);

    expect(ok).toBe(true);
    expect(vm.assignments.find((a) => a.id === target.id)?.isActive).toBe(false);
  });

  test('deactivateAssignment triggers AntiLockoutPolicy error for sole SystemAdmin', async () => {
    await vm.loadData();

    // Mock only 1 active admin assignment
    const adminAssignment = vm.assignments.find(
      (a) => a.isActive && a.permissionSetCode === SYSTEM_ADMIN_SET_CODE
    );

    if (adminAssignment) {
      // Filter repo to only have this single admin
      const allOtherAdmins = vm.assignments.filter(
        (a) => a.isActive && a.permissionSetCode === SYSTEM_ADMIN_SET_CODE && a.id !== adminAssignment.id
      );
      for (const otherAdmin of allOtherAdmins) {
        await assignRepo.deactivateAssignment(otherAdmin.id);
      }
      await vm.loadData();

      const ok = await vm.deactivateAssignment(adminAssignment.id);

      expect(ok).toBe(false);
      expect(vm.errorMessage).toContain('SystemAdmin duy nhất');
    }
  });

  test('createAssignment rejects invalid data scope JSON', async () => {
    await vm.loadData();

    const success = await vm.createAssignment({
      principalKey: 'baduser@ctin.vn',
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"all": true}',
    });

    expect(success).toBe(false);
    expect(vm.errorMessage).toContain('Loại phạm vi dữ liệu không được hỗ trợ');
  });
});
