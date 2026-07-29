import { AuthorizationPolicy, TicketEntitySample } from '../../../../src/features/supportAccess/domain/policies/AuthorizationPolicy';
import { EffectiveDataScopeExpression } from '../../../../src/features/supportAccess/domain/models';

describe('AuthorizationPolicy & Entity Matcher', () => {
  const policy = new AuthorizationPolicy();

  it('should allow SystemAdmin for any entity', () => {
    const adminExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: true,
      all: true,
      keyedScopes: {},
      dynamicScopes: [],
      sources: []
    };
    const ticket: TicketEntitySample = { id: 1, region: 'MB' };
    expect(policy.isEntityAllowed(ticket, adminExpr, 'user@ctin.vn')).toBe(true);
  });

  it('should allow ticket if all === true', () => {
    const allExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: true,
      keyedScopes: {},
      dynamicScopes: [],
      sources: []
    };
    const ticket: TicketEntitySample = { id: 1, region: 'MN' };
    expect(policy.isEntityAllowed(ticket, allExpr, 'user@ctin.vn')).toBe(true);
  });

  it('should allow ticket if region matches keyedScopes', () => {
    const regionExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: { Region: ['MB', 'MT'] },
      dynamicScopes: [],
      sources: []
    };
    expect(policy.isEntityAllowed({ id: 1, region: 'MB' }, regionExpr, 'user@ctin.vn')).toBe(true);
    expect(policy.isEntityAllowed({ id: 2, region: 'MN' }, regionExpr, 'user@ctin.vn')).toBe(false);
  });

  it('should deny when no scope matches', () => {
    const emptyExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: {},
      dynamicScopes: [],
      sources: []
    };
    expect(policy.isEntityAllowed({ id: 1, region: 'MB' }, emptyExpr, 'user@ctin.vn')).toBe(false);
  });

  it('should allow ticket if dynamicScope Assigned matches user', () => {
    const dynamicExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: {},
      dynamicScopes: ['Assigned'],
      sources: []
    };
    expect(policy.isEntityAllowed({ id: 1, assignee: 'agent@ctin.vn' }, dynamicExpr, 'agent@ctin.vn')).toBe(true);
    expect(policy.isEntityAllowed({ id: 2, assignee: 'other@ctin.vn' }, dynamicExpr, 'agent@ctin.vn')).toBe(false);
  });

  it('should allow ticket if dynamicScope Own matches createdBy', () => {
    const ownExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: {},
      dynamicScopes: ['Own'],
      sources: []
    };
    expect(policy.isEntityAllowed({ id: 1, createdBy: 'creator@ctin.vn' }, ownExpr, 'creator@ctin.vn')).toBe(true);
    expect(policy.isEntityAllowed({ id: 2, createdBy: 'other@ctin.vn' }, ownExpr, 'creator@ctin.vn')).toBe(false);
  });

  it('should allow ticket if dynamicScope Participating matches user in participants', () => {
    const partExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: {},
      dynamicScopes: ['Participating'],
      sources: []
    };
    expect(policy.isEntityAllowed({ id: 1, participants: ['a@ctin.vn', 'b@ctin.vn'] }, partExpr, 'a@ctin.vn')).toBe(true);
    expect(policy.isEntityAllowed({ id: 2, participants: ['b@ctin.vn'] }, partExpr, 'a@ctin.vn')).toBe(false);
  });

  it('should allow ticket if any keyed or dynamic scope matches (OR logic)', () => {
    const mixedExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: { Region: ['MB'] },
      dynamicScopes: ['Assigned'],
      sources: []
    };
    // Ticket in MN but assigned to user => allowed via Assigned
    expect(policy.isEntityAllowed({ id: 1, region: 'MN', assignee: 'agent@ctin.vn' }, mixedExpr, 'agent@ctin.vn')).toBe(true);
    // Ticket in MB but not assigned => allowed via Region
    expect(policy.isEntityAllowed({ id: 2, region: 'MB' }, mixedExpr, 'agent@ctin.vn')).toBe(true);
  });
});
