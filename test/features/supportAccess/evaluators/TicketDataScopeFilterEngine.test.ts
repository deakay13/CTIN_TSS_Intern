import { TicketDataScopeFilterEngine, IDataScopePreviewTicket } from '../../../../src/features/supportAccess/domain/evaluators/TicketDataScopeFilterEngine';
import { EffectiveDataScopeExpression } from '../../../../src/features/supportAccess/domain/models';

describe('TicketDataScopeFilterEngine', () => {
  const emptyScope = (): EffectiveDataScopeExpression => ({
    isSystemAdmin: false,
    all: false,
    keyedScopes: {},
    dynamicScopes: [],
    sources: [],
    issues: [],
  });

  const sampleTicket: IDataScopePreviewTicket = {
    id: 'tkt-1',
    ticketNumber: 'TKT-2026-0001',
    regionKey: 'North',
    assignedTeamKey: 'TEAM_NORTH_TSS',
    projectKey: 'PROJ-CRM',
    customerKey: 'CUST-EVN',
    createdByEmail: 'user1@ctin.vn',
    primaryAssigneeEmail: 'staff2@ctin.vn',
    participantEmails: ['dev1@ctin.vn'],
  };

  it('allows all preview tickets when scope.all or isSystemAdmin is true', () => {
    expect(TicketDataScopeFilterEngine.matchesTicket(sampleTicket, 'user1@ctin.vn', { ...emptyScope(), all: true })).toBe(true);
    expect(TicketDataScopeFilterEngine.matchesTicket(sampleTicket, 'user1@ctin.vn', { ...emptyScope(), isSystemAdmin: true })).toBe(true);
  });

  it.each([
    [{ Region: ['North'] }],
    [{ Team: ['TEAM_NORTH_TSS'] }],
    [{ Project: ['PROJ-CRM'] }],
    [{ Customer: ['CUST-EVN'] }],
  ])('matches preview ticket through keyed scope %#', (keyedScopes) => {
    const scope = { ...emptyScope(), keyedScopes } as EffectiveDataScopeExpression;
    expect(TicketDataScopeFilterEngine.matchesTicket(sampleTicket, 'user1@ctin.vn', scope)).toBe(true);
  });

  it('matches dynamic scopes through the authorization policy', () => {
    expect(TicketDataScopeFilterEngine.matchesTicket(
      sampleTicket,
      'user1@ctin.vn',
      { ...emptyScope(), dynamicScopes: ['Own'] }
    )).toBe(true);
    expect(TicketDataScopeFilterEngine.matchesTicket(
      sampleTicket,
      'staff2@ctin.vn',
      { ...emptyScope(), dynamicScopes: ['Assigned'] }
    )).toBe(true);
    expect(TicketDataScopeFilterEngine.matchesTicket(
      sampleTicket,
      'dev1@ctin.vn',
      { ...emptyScope(), dynamicScopes: ['Participating'] }
    )).toBe(true);
  });

  it('does not match Assigned through support team membership', () => {
    expect(TicketDataScopeFilterEngine.matchesTicket(
      sampleTicket,
      'member@ctin.vn',
      { ...emptyScope(), dynamicScopes: ['Assigned'] }
    )).toBe(false);
  });

  it('describes logical filters without production OData field names', () => {
    const scope: EffectiveDataScopeExpression = {
      ...emptyScope(),
      keyedScopes: { Region: ['North'], Project: ['PROJ-CRM'] },
      dynamicScopes: ['Own'],
    };
    expect(TicketDataScopeFilterEngine.describeLogicalFilter('user1@ctin.vn', scope))
      .toBe('Region=North OR Project=PROJ-CRM OR Own=user1@ctin.vn');
  });

  it('describes Participating and denied scopes', () => {
    expect(TicketDataScopeFilterEngine.describeLogicalFilter(
      'user@ctin.vn',
      { ...emptyScope(), dynamicScopes: ['Participating'] }
    )).toBe('Participating=user@ctin.vn');
    expect(TicketDataScopeFilterEngine.describeLogicalFilter('user@ctin.vn', emptyScope())).toBe('DENY');
  });
});
