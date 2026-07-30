import { TicketDataScopeFilterEngine, ITicketSimple, IUserRoutingContext } from '../../../../src/features/supportAccess/domain/evaluators/TicketDataScopeFilterEngine';
import { EffectiveDataScopeExpression } from '../../../../src/features/supportAccess/domain/models';

describe('TicketDataScopeFilterEngine', () => {
  const sampleTicket: ITicketSimple = {
    id: 'tkt-1',
    ticketNumber: 'TKT-2026-0001',
    region: 'North',
    projectKey: 'PROJ-CRM',
    customerKey: 'CUST-EVN',
    createdById: 'user1@ctin.vn',
    assignedToId: 'staff2@ctin.vn',
    assignedTeamCode: 'TEAM_NORTH_TSS',
    participantEmails: ['dev1@ctin.vn']
  };

  const userContext: IUserRoutingContext = {
    userId: 'user1@ctin.vn',
    userEmail: 'user1@ctin.vn',
    teamCodes: ['TEAM_NORTH_TSS']
  };

  it('should allow all tickets when scope.all is true or isSystemAdmin is true', () => {
    const scopeAdmin: EffectiveDataScopeExpression = {
      isSystemAdmin: true,
      all: false,
      keyedScopes: {},
      dynamicScopes: [],
      sources: []
    };
    expect(TicketDataScopeFilterEngine.matchesTicket(sampleTicket, userContext, scopeAdmin)).toBe(true);
  });

  it('should match ticket based on keyed scope Region', () => {
    const scopeRegion: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: { Region: ['North'] },
      dynamicScopes: [],
      sources: []
    };
    expect(TicketDataScopeFilterEngine.matchesTicket(sampleTicket, userContext, scopeRegion)).toBe(true);

    const scopeSouth: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: { Region: ['South'] },
      dynamicScopes: [],
      sources: []
    };
    expect(TicketDataScopeFilterEngine.matchesTicket(sampleTicket, userContext, scopeSouth)).toBe(false);
  });

  it('should match ticket based on dynamic scope Own', () => {
    const scopeOwn: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: {},
      dynamicScopes: ['Own'],
      sources: []
    };
    expect(TicketDataScopeFilterEngine.matchesTicket(sampleTicket, userContext, scopeOwn)).toBe(true);
  });

  it('should build valid OData $filter string', () => {
    const scope: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: { Region: ['North'], Project: ['PROJ-CRM'] },
      dynamicScopes: ['Own'],
      sources: []
    };
    const odataFilter = TicketDataScopeFilterEngine.buildODataFilter(userContext, scope);
    expect(odataFilter).toContain("Region eq 'North'");
    expect(odataFilter).toContain("ProjectKey eq 'PROJ-CRM'");
    expect(odataFilter).toContain("Author/EMail eq 'user1@ctin.vn'");
  });
});
