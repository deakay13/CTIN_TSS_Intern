import { AuthorizationPolicy } from '../../../../src/features/supportAccess/domain/policies/AuthorizationPolicy';
import { EffectiveDataScopeExpression } from '../../../../src/features/supportAccess/domain/models';

describe('AuthorizationPolicy & Resource Matcher', () => {
  const policy = new AuthorizationPolicy();

  const emptyScope = (): EffectiveDataScopeExpression => ({
    isSystemAdmin: false,
    all: false,
    keyedScopes: {},
    dynamicScopes: [],
    sources: [],
    issues: [],
  });

  it('allows System Admin and All scopes for any resource', () => {
    expect(policy.isResourceAllowed({ id: 1 }, { ...emptyScope(), isSystemAdmin: true }, 'user@ctin.vn')).toBe(true);
    expect(policy.isResourceAllowed({ id: 2 }, { ...emptyScope(), all: true }, 'user@ctin.vn')).toBe(true);
  });

  it('denies by default when no Data Scope matches the resource', () => {
    expect(policy.isResourceAllowed({ id: 1 }, emptyScope(), 'user@ctin.vn')).toBe(false);
  });

  it.each([
    ['All', { ...emptyScope(), all: true }, { id: 1 }, true],
    ['Region', { ...emptyScope(), keyedScopes: { Region: ['MB'] } }, { id: 1, regionKey: 'MN' }, false],
    ['Team', { ...emptyScope(), keyedScopes: { Team: ['TEAM_A'] } }, { id: 1, assignedTeamKey: 'TEAM_B' }, false],
    ['Project', { ...emptyScope(), keyedScopes: { Project: ['P01'] } }, { id: 1, projectKey: 'P02' }, false],
    ['Customer', { ...emptyScope(), keyedScopes: { Customer: ['C01'] } }, { id: 1, customerKey: 'C02' }, false],
    ['Own', { ...emptyScope(), dynamicScopes: ['Own'] }, { id: 1, createdByEmail: 'other@ctin.vn' }, false],
    ['Assigned', { ...emptyScope(), dynamicScopes: ['Assigned'] }, { id: 1, primaryAssigneeEmail: 'other@ctin.vn' }, false],
    ['Participating', { ...emptyScope(), dynamicScopes: ['Participating'] }, { id: 1, participantEmails: ['other@ctin.vn'] }, false],
  ] as const)('evaluates %s independently and fails closed on a non-match', (_name, scope, resource, expected) => {
    expect(policy.isResourceAllowed(
      resource as Parameters<AuthorizationPolicy['isResourceAllowed']>[0],
      scope as EffectiveDataScopeExpression,
      'user@ctin.vn',
    )).toBe(expected);
  });

  it.each([
    ['Region', { regionKey: 'MB' }, { Region: ['mb'] }],
    ['Team', { assignedTeamKey: 'TEAM_A' }, { Team: ['team_a'] }],
    ['Project', { projectKey: 'P01' }, { Project: ['p01'] }],
    ['Customer', { customerKey: 'C01' }, { Customer: ['c01'] }],
  ])('allows keyed scope %s case-insensitively', (_name, resourceFields, keyedScopes) => {
    const scope = { ...emptyScope(), keyedScopes } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, ...resourceFields }, scope, 'user@ctin.vn')).toBe(true);
  });

  it.each([
    [{ regionKey: 'MN' }, { Region: ['MB'] }],
    [{ assignedTeamKey: 'TEAM_B' }, { Team: ['TEAM_A'] }],
    [{ projectKey: 'P02' }, { Project: ['P01'] }],
    [{ customerKey: 'C02' }, { Customer: ['C01'] }],
  ])('denies keyed scopes when values are missing or mismatched', (resourceFields, keyedScopes) => {
    const scope = { ...emptyScope(), keyedScopes } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, ...resourceFields }, scope, 'user@ctin.vn')).toBe(false);
  });

  it('allows Own when createdByEmail matches the current user', () => {
    const scope = { ...emptyScope(), dynamicScopes: ['Own'] } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, createdByEmail: 'CREATOR@CTIN.VN' }, scope, 'creator@ctin.vn')).toBe(true);
    expect(policy.isResourceAllowed({ id: 2, createdByEmail: 'other@ctin.vn' }, scope, 'creator@ctin.vn')).toBe(false);
  });

  it('does not treat assigned Team membership as Assigned', () => {
    const scope = { ...emptyScope(), dynamicScopes: ['Assigned'] } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, assignedTeamKey: 'TEAM_A' }, scope, 'member@ctin.vn')).toBe(false);
  });

  it('allows Assigned only for the primary assignee', () => {
    const scope = { ...emptyScope(), dynamicScopes: ['Assigned'] } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, primaryAssigneeEmail: 'AGENT@CTIN.VN' }, scope, 'agent@ctin.vn')).toBe(true);
    expect(policy.isResourceAllowed({ id: 2, primaryAssigneeEmail: 'other@ctin.vn' }, scope, 'agent@ctin.vn')).toBe(false);
  });

  it('allows Participating from participantEmails', () => {
    const scope = { ...emptyScope(), dynamicScopes: ['Participating'] } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, participantEmails: ['COLLAB@CTIN.VN'] }, scope, 'collab@ctin.vn')).toBe(true);
    expect(policy.isResourceAllowed({ id: 2, participantEmails: ['other@ctin.vn'] }, scope, 'collab@ctin.vn')).toBe(false);
  });

  it('matches an English region code against its Vietnamese SharePoint label', () => {
    const scope = { ...emptyScope(), keyedScopes: { Region: ['Central'] } } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, regionKey: 'Miền Trung' }, scope, 'user@ctin.vn')).toBe(true);
    expect(policy.isResourceAllowed({ id: 2, regionKey: 'Miền Nam' }, scope, 'user@ctin.vn')).toBe(false);
  });

  it('denies a nationwide-tagged resource for a different single-region scope', () => {
    const scope = { ...emptyScope(), keyedScopes: { Region: ['Central'] } } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, regionKey: 'Toàn quốc' }, scope, 'user@ctin.vn')).toBe(false);
  });

  it('allows a nationwide-tagged resource for an equivalent nationwide Region scope', () => {
    const scope = { ...emptyScope(), keyedScopes: { Region: ['Nationwide'] } } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, regionKey: 'Toàn quốc' }, scope, 'user@ctin.vn')).toBe(true);
  });

  it('fails closed for a Region scope when the resource has no region at all', () => {
    const scope = { ...emptyScope(), keyedScopes: { Region: ['Central'] } } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1 }, scope, 'user@ctin.vn')).toBe(false);
  });

  it('allows when any keyed or dynamic scope matches', () => {
    const scope = {
      ...emptyScope(),
      keyedScopes: { Region: ['MB'] },
      dynamicScopes: ['Assigned'],
    } as EffectiveDataScopeExpression;
    expect(policy.isResourceAllowed({ id: 1, regionKey: 'MN', primaryAssigneeEmail: 'agent@ctin.vn' }, scope, 'agent@ctin.vn')).toBe(true);
    expect(policy.isResourceAllowed({ id: 2, regionKey: 'MB' }, scope, 'agent@ctin.vn')).toBe(true);
  });
});
