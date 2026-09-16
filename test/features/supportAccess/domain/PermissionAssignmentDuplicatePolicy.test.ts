import { PermissionAssignmentDuplicatePolicy } from '../../../../src/features/supportAccess/domain/policies/PermissionAssignmentDuplicatePolicy';
import type { PermissionAssignment } from '../../../../src/features/supportAccess/domain/models';

const assignment = (overrides: Partial<PermissionAssignment> = {}): PermissionAssignment => ({
  id: 1,
  principalKey: 'engineer@ctin.vn',
  principalType: 'User',
  permissionSetId: 4,
  permissionSetCode: 'TKT_SUPPORT_ENGINEER',
  dataScopeJson: '{"scopeType":"Region","keys":["NORTH","SOUTH"]}',
  isActive: true,
  ...overrides,
});

describe('PermissionAssignmentDuplicatePolicy', () => {
  it('matches an active semantic duplicate after normalizing identity and scope keys', () => {
    const duplicate = PermissionAssignmentDuplicatePolicy.findActiveDuplicate(
      [assignment()],
      assignment({
        id: 99,
        principalKey: ' ENGINEER@CTIN.VN ',
        permissionSetId: '4',
        dataScopeJson: '{"keys":["south","north"],"scopeType":"Region"}',
      })
    );

    expect(duplicate?.id).toBe(1);
  });

  it('allows a different permission set or data scope and ignores inactive matches', () => {
    const existing = assignment();

    expect(PermissionAssignmentDuplicatePolicy.findActiveDuplicate(
      [existing],
      assignment({ permissionSetId: 5 })
    )).toBeUndefined();
    expect(PermissionAssignmentDuplicatePolicy.findActiveDuplicate(
      [existing],
      assignment({ dataScopeJson: '{"scopeType":"Region","keys":["CENTRAL"]}' })
    )).toBeUndefined();
    expect(PermissionAssignmentDuplicatePolicy.findActiveDuplicate(
      [assignment({ isActive: false })],
      assignment()
    )).toBeUndefined();
  });

  it('excludes the assignment currently being edited', () => {
    const existing = assignment();

    expect(PermissionAssignmentDuplicatePolicy.findActiveDuplicate(
      [existing],
      existing,
      existing.id
    )).toBeUndefined();
  });

  it('finds an inactive semantic duplicate separately', () => {
    const inactive = assignment({ isActive: false });

    expect(PermissionAssignmentDuplicatePolicy.findInactiveDuplicate(
      [inactive],
      assignment({ id: 2 })
    )?.id).toBe(inactive.id);
  });
});
