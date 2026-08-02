import { EffectivePermissionEvaluator } from '../../../../../src/features/supportAccess/domain/evaluators/EffectivePermissionEvaluator';
import { PermissionAssignment, PermissionSet } from '../../../../../src/features/supportAccess/domain/models';

const permissionSets: PermissionSet[] = [
  {
    id: 1,
    permissionSetCode: 'TKT_AGENT',
    title: 'Nhân viên hỗ trợ',
    actionCodes: ['ticket.read'],
  },
];

const directAssignment: PermissionAssignment = {
  id: 10,
  principalKey: 'minhnv@ctin.vn',
  principalType: 'User',
  permissionSetId: 1,
  permissionSetCode: 'TKT_AGENT',
  dataScopeJson: '{"scopeType":"All"}',
  isActive: true,
};

describe('EffectivePermissionEvaluator', () => {
  it('grants an action from an active known principal assignment and preserves its source', () => {
    const evaluator = new EffectivePermissionEvaluator();

    const result = evaluator.evaluate({
      actionCode: 'ticket.read',
      permissionSets,
      knownAssignments: [directAssignment],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });

    expect(result.decision).toBe('granted');
    expect(result.effectiveScope.all).toBe(true);
    expect(result.sources).toEqual([
      expect.objectContaining({
        assignmentId: 10,
        principalType: 'User',
        principalKey: 'minhnv@ctin.vn',
        permissionSetCode: 'TKT_AGENT',
      }),
    ]);
  });

  it('grants all scope to a known active SystemAdmin assignment', () => {
    const evaluator = new EffectivePermissionEvaluator();

    const result = evaluator.evaluate({
      actionCode: 'ticket.read',
      permissionSets,
      knownAssignments: [{ ...directAssignment, id: 11, permissionSetCode: 'ADM_SYS_ADMIN' }],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });

    expect(result.decision).toBe('granted');
    expect(result.effectiveScope).toMatchObject({ isSystemAdmin: true, all: true });
    expect(result.sources[0]).toMatchObject({ assignmentId: 11, permissionSetCode: 'ADM_SYS_ADMIN' });
  });

  it('returns indeterminate when an unresolved M365 assignment can grant the action', () => {
    const evaluator = new EffectivePermissionEvaluator();

    const result = evaluator.evaluate({
      actionCode: 'ticket.read',
      permissionSets,
      knownAssignments: [],
      m365ImpactAssignments: [{ ...directAssignment, id: 12, principalType: 'M365Group' }],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });

    expect(result.decision).toBe('indeterminate');
    expect(result.sources).toEqual([]);
  });
});
