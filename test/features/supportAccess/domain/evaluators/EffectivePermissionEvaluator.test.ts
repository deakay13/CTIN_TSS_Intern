import { EffectivePermissionEvaluator } from '../../../../../src/features/supportAccess/domain/evaluators/EffectivePermissionEvaluator';
import { PermissionAssignment, PermissionSet } from '../../../../../src/features/supportAccess/domain/models';
import { FRM_PERMISSION_ACTION_CODES } from '../../../../../src/features/supportAccess/constants';
import { TICKET_PERMISSION_ACTION_CODE_LIST } from '../../../../../src/features/tickets/contracts/TicketAuthorization';

const RBAC_ACTION_CODES = [...TICKET_PERMISSION_ACTION_CODE_LIST, ...FRM_PERMISSION_ACTION_CODES] as const;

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
  it('keeps the canonical action matrix complete and free of duplicates', () => {
    expect(TICKET_PERMISSION_ACTION_CODE_LIST).toHaveLength(16);
    expect(FRM_PERMISSION_ACTION_CODES).toHaveLength(4);
    expect(new Set(RBAC_ACTION_CODES).size).toBe(20);
  });

  it.each(RBAC_ACTION_CODES)('grants only the explicitly mapped action %s', (actionCode) => {
    const evaluator = new EffectivePermissionEvaluator();
    const isolatedSet: PermissionSet = {
      id: 99,
      permissionSetCode: 'RBAC_ISOLATED',
      title: 'Isolated permission',
      actionCodes: [actionCode],
    };
    const isolatedAssignment: PermissionAssignment = {
      ...directAssignment,
      permissionSetId: isolatedSet.id,
      permissionSetCode: isolatedSet.permissionSetCode,
    };

    const granted = evaluator.evaluate({
      actionCode,
      permissionSets: [isolatedSet],
      knownAssignments: [isolatedAssignment],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });
    const unrelatedAction = RBAC_ACTION_CODES.find((candidate) => candidate !== actionCode)!;
    const denied = evaluator.evaluate({
      actionCode: unrelatedAction,
      permissionSets: [isolatedSet],
      knownAssignments: [isolatedAssignment],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });

    expect(granted.decision).toBe('granted');
    expect(denied.decision).toBe('denied');
  });

  it.each(RBAC_ACTION_CODES)('denies %s when the principal has no assignment', (actionCode) => {
    const result = new EffectivePermissionEvaluator().evaluate({
      actionCode,
      permissionSets: [{ ...permissionSets[0], actionCodes: [actionCode] }],
      knownAssignments: [],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: false,
      isSiteAdminFallback: false,
    });

    expect(result.decision).toBe('denied');
    expect(result.sources).toEqual([]);
  });

  it.each(['User', 'SupportTeam'] as const)('grants through an active %s assignment', (principalType) => {
    const evaluator = new EffectivePermissionEvaluator();
    const result = evaluator.evaluate({
      actionCode: 'ticket.read',
      permissionSets,
      knownAssignments: [{ ...directAssignment, principalType }],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });

    expect(result.decision).toBe('granted');
    expect(result.sources[0].principalType).toBe(principalType);
  });

  it('denies inactive assignments and invalid scope JSON', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const evaluator = new EffectivePermissionEvaluator();
    const inactive = evaluator.evaluate({
      actionCode: 'ticket.read',
      permissionSets,
      knownAssignments: [{ ...directAssignment, isActive: false }],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });
    const invalidScope = evaluator.evaluate({
      actionCode: 'ticket.read',
      permissionSets,
      knownAssignments: [{ ...directAssignment, dataScopeJson: '{invalid' }],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });

    expect(inactive.decision).toBe('denied');
    expect(invalidScope.decision).toBe('denied');
    expect(invalidScope.issues).toEqual([expect.objectContaining({ code: 'INVALID_JSON' })]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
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

  it('does not let a SystemAdmin assignment bypass an action absent from its Permission Set', () => {
    const evaluator = new EffectivePermissionEvaluator();

    const result = evaluator.evaluate({
      actionCode: 'ticket.read',
      permissionSets,
      knownAssignments: [{ ...directAssignment, id: 11, permissionSetCode: 'ADM_SYS_ADMIN' }],
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment: true,
      isSiteAdminFallback: false,
    });

    expect(result.decision).toBe('denied');
    expect(result.sources).toEqual([]);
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
