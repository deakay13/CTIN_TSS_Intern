import { AntiLockoutPolicy } from '../../../../src/features/supportAccess/domain/policies/AntiLockoutPolicy';
import { PermissionAssignment } from '../../../../src/features/supportAccess/domain/models';

describe('AntiLockoutPolicy', () => {
  const policy = new AntiLockoutPolicy();

  it('should throw error when deactivating the last active SystemAdmin assignment', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'admin@ctin.vn', principalType: 'User', permissionSetId: 1, permissionSetCode: 'ADM_SYS_ADMIN', dataScopeJson: '{"scopeType":"All"}', isActive: true },
      { id: 2, principalKey: 'user@ctin.vn', principalType: 'User', permissionSetId: 2, permissionSetCode: 'TKT_AGENT', dataScopeJson: '{"scopeType":"Region","keys":["MB"]}', isActive: true }
    ];
    expect(() => {
      policy.validateAssignmentDeactivation(1, assignments);
    }).toThrow('Không thể xóa hoặc hủy kích hoạt SystemAdmin duy nhất còn lại trong hệ thống (Anti Lock-out Protection)');
  });

  it('should allow deactivation if more than 1 active SystemAdmin assignments exist', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'admin1@ctin.vn', principalType: 'User', permissionSetId: 1, permissionSetCode: 'ADM_SYS_ADMIN', dataScopeJson: '{"scopeType":"All"}', isActive: true },
      { id: 2, principalKey: 'admin2@ctin.vn', principalType: 'User', permissionSetId: 1, permissionSetCode: 'ADM_SYS_ADMIN', dataScopeJson: '{"scopeType":"All"}', isActive: true }
    ];
    expect(() => {
      policy.validateAssignmentDeactivation(1, assignments);
    }).not.toThrow();
  });

  it('should not throw for non-SystemAdmin assignment even if it is the only one', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'user@ctin.vn', principalType: 'User', permissionSetId: 2, permissionSetCode: 'TKT_AGENT', dataScopeJson: '{"scopeType":"Region","keys":["MB"]}', isActive: true }
    ];
    expect(() => {
      policy.validateAssignmentDeactivation(1, assignments);
    }).not.toThrow();
  });

  it('should not throw if target assignment is already inactive', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'admin@ctin.vn', principalType: 'User', permissionSetId: 1, permissionSetCode: 'ADM_SYS_ADMIN', dataScopeJson: '{"scopeType":"All"}', isActive: false }
    ];
    expect(() => {
      policy.validateAssignmentDeactivation(1, assignments);
    }).not.toThrow();
  });
});
