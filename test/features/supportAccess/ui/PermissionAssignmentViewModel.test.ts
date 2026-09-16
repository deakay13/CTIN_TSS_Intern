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

  test('createAssignment rejects an active semantic duplicate', async () => {
    await vm.loadData();
    const createAssignment = jest.spyOn(assignRepo, 'createAssignment');

    const success = await vm.createAssignment({
      principalKey: ' ADMIN@CTIN.VN ',
      principalType: 'User',
      permissionSetId: '1',
      permissionSetCode: SYSTEM_ADMIN_SET_CODE,
      dataScopeJson: '{"scopeType":"All"}',
    });

    expect(success).toBe(false);
    expect(vm.errorMessage).toBe('Bản ghi gán quyền này đã tồn tại và đang hoạt động.');
    expect(createAssignment).not.toHaveBeenCalled();
  });

  test('createAssignment allows the same principal with a different permission set or scope', async () => {
    await vm.loadData();

    await expect(vm.createAssignment({
      principalKey: 'agent@ctin.vn',
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"Region","keys":["MB","MN"]}',
    })).resolves.toBe(true);
    await expect(vm.createAssignment({
      principalKey: 'agent@ctin.vn',
      principalType: 'User',
      permissionSetId: 4,
      permissionSetCode: 'TKT_AGENT',
      dataScopeJson: '{"scopeType":"Region","keys":["MT"]}',
    })).resolves.toBe(true);
  });

  test('createAssignment reactivates an inactive semantic duplicate instead of adding a row', async () => {
    await vm.loadData();
    await assignRepo.deactivateAssignment(4);
    await vm.loadData();
    const createAssignment = jest.spyOn(assignRepo, 'createAssignment');
    const updateAssignment = jest.spyOn(assignRepo, 'updateAssignment');

    const success = await vm.createAssignment({
      principalKey: 'AGENT@CTIN.VN',
      principalType: 'User',
      permissionSetId: '4',
      permissionSetCode: 'TKT_AGENT',
      dataScopeJson: '{"scopeType":"Region","keys":["mn","MB"]}',
    });

    expect(success).toBe(true);
    expect(createAssignment).not.toHaveBeenCalled();
    expect(updateAssignment).toHaveBeenCalledWith(4, expect.objectContaining({ isActive: true }));
    expect(vm.assignments.find((item) => item.id === 4)?.isActive).toBe(true);
    expect(vm.successMessage).toContain('Đã kích hoạt lại gán quyền');
  });

  test('createAssignment ignores a second submission while the first is pending', async () => {
    await vm.loadData();
    let resolveAssignments!: (value: []) => void;
    const pendingAssignments = new Promise<[]>((resolve) => { resolveAssignments = resolve; });
    jest.spyOn(assignRepo, 'getAssignmentsByPrincipals').mockReturnValueOnce(pendingAssignments);
    const createAssignment = jest.spyOn(assignRepo, 'createAssignment');
    const params = {
      principalKey: 'pending@ctin.vn',
      principalType: 'User' as const,
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    };

    const first = vm.createAssignment(params);
    await expect(vm.createAssignment(params)).resolves.toBe(false);
    resolveAssignments([]);

    await expect(first).resolves.toBe(true);
    expect(createAssignment).toHaveBeenCalledTimes(1);
  });

  test('createAssignments continues after individual failures and reports a summary', async () => {
    await vm.loadData();
    const getAssignments = jest.spyOn(assignRepo, 'getAssignmentsByPrincipals');
    const originalCreate = assignRepo.createAssignment.bind(assignRepo);
    jest.spyOn(assignRepo, 'createAssignment').mockImplementation(async (assignment) => {
      if (assignment.principalKey === 'failed@ctin.vn') {
        throw new Error('Không thể ghi bản ghi');
      }
      return originalCreate(assignment);
    });

    const result = await vm.createAssignments(
      [' ADMIN@CTIN.VN ', 'new.user@ctin.vn', 'failed@ctin.vn', 'NEW.USER@ctin.vn'],
      {
        principalType: 'User',
        permissionSetId: 1,
        permissionSetCode: SYSTEM_ADMIN_SET_CODE,
        dataScopeJson: '{"scopeType":"All"}',
      },
    );

    expect(result).toEqual({
      totalCount: 3,
      createdCount: 1,
      reactivatedCount: 0,
      skippedCount: 1,
      failures: [{ principalKey: 'failed@ctin.vn', message: 'Không thể ghi bản ghi' }],
    });
    expect(getAssignments).toHaveBeenCalledTimes(1);
    expect(getAssignments).toHaveBeenCalledWith(['ADMIN@CTIN.VN', 'new.user@ctin.vn', 'failed@ctin.vn']);
    expect(vm.assignments.some((assignment) => assignment.principalKey === 'new.user@ctin.vn')).toBe(true);
    expect(vm.successMessage).toBe('Đã xử lý 3 người: 1 thành công, 1 đã tồn tại, 1 lỗi.');
  });

  test('createAssignments reactivates inactive duplicates and creates other assignments', async () => {
    await vm.loadData();
    await assignRepo.deactivateAssignment(4);
    await vm.loadData();

    const result = await vm.createAssignments(
      ['agent@ctin.vn', 'new.agent@ctin.vn'],
      {
        principalType: 'User',
        permissionSetId: 4,
        permissionSetCode: 'TKT_AGENT',
        dataScopeJson: '{"scopeType":"Region","keys":["MN","MB"]}',
      },
    );

    expect(result.createdCount).toBe(1);
    expect(result.reactivatedCount).toBe(1);
    expect(result.skippedCount).toBe(0);
    expect(result.failures).toEqual([]);
  });

  test('createAssignments rejects an empty principal selection', async () => {
    const createAssignment = jest.spyOn(assignRepo, 'createAssignment');

    const result = await vm.createAssignments([], {
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    });

    expect(result.totalCount).toBe(0);
    expect(createAssignment).not.toHaveBeenCalled();
    expect(vm.errorMessage).toBe('Vui lòng chọn ít nhất một nhân sự.');
  });

  test('updateAssignment rejects a duplicate while excluding the edited assignment itself', async () => {
    await vm.loadData();
    await vm.createAssignment({
      principalKey: 'agent@ctin.vn',
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    });
    const target = vm.assignments[0];
    const updateAssignment = jest.spyOn(assignRepo, 'updateAssignment');

    const success = await vm.updateAssignment({
      id: target.id,
      permissionSetId: 4,
      permissionSetCode: 'TKT_AGENT',
      dataScopeJson: '{"scopeType":"Region","keys":["MN","mb"]}',
    });

    expect(success).toBe(false);
    expect(vm.errorMessage).toBe('Bản ghi gán quyền này đã tồn tại và đang hoạt động.');
    expect(updateAssignment).not.toHaveBeenCalled();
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
