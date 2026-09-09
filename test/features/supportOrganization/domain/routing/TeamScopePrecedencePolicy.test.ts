import { ROUTING_SCOPE_PRECEDENCE } from '../../../../../src/features/supportOrganization/constants';
import { TeamScopePrecedencePolicy } from '../../../../../src/features/supportOrganization/domain/policies/TeamScopePrecedencePolicy';
import { ITeamScope } from '../../../../../src/features/supportOrganization/domain/models/TeamScope';

const scope = (
  id: string,
  scopeType: ITeamScope['scopeType'],
  priority: number,
  scopeValueKey = id,
): ITeamScope => ({
  id,
  teamId: 'team-1',
  teamCode: 'TEAM-1',
  scopeType,
  scopeValueKey,
  priority,
  isActive: true,
});

describe('TeamScopePrecedencePolicy', () => {
  it('publishes the approved precedence contract', () => {
    expect(ROUTING_SCOPE_PRECEDENCE).toEqual({
      Project: 0,
      Customer: 1,
      Technology: 2,
      Specialization: 3,
      DomainRouting: 4,
      Region: 5,
      SLA: 6,
      Severity: 6,
      Default: 7,
      // Legacy group-profile rank; never matches or ranks in routing.
      Domain: 3,
    });
  });

  it('ranks DomainRouting between Specialization and Region at the same Priority', () => {
    const decisive = TeamScopePrecedencePolicy.getDecisiveScope([
      scope('domain-routing', 'DomainRouting', 10),
      scope('region', 'Region', 10),
    ]);

    expect(decisive).toMatchObject({ id: 'domain-routing', scopeType: 'DomainRouting' });
    expect(TeamScopePrecedencePolicy.getRank('Specialization')).toBeLessThan(
      TeamScopePrecedencePolicy.getRank('DomainRouting'),
    );
  });

  it('uses the smallest Priority before scope precedence without mutating the input', () => {
    const matched = [
      scope('technology', 'Technology', 20),
      scope('region', 'Region', 10),
    ];

    const decisive = TeamScopePrecedencePolicy.getDecisiveScope(matched);

    expect(decisive).toMatchObject({ id: 'region', scopeType: 'Region' });
    expect(matched.map((item) => item.id)).toEqual(['technology', 'region']);
  });

  it('uses Technology before Specialization at the same Priority', () => {
    const decisive = TeamScopePrecedencePolicy.getDecisiveScope([
      scope('specialization', 'Specialization', 10),
      scope('technology', 'Technology', 10),
    ]);

    expect(decisive).toMatchObject({ id: 'technology', scopeType: 'Technology' });
  });

  it('shares SLA and Severity rank while using stable type/key/id fallbacks', () => {
    const decisive = TeamScopePrecedencePolicy.getDecisiveScope([
      scope('severity-b', 'Severity', 10, 'B'),
      scope('severity-a', 'Severity', 10, 'A'),
      scope('sla-z', 'SLA', 10, 'Z'),
    ]);

    expect(TeamScopePrecedencePolicy.getRank('SLA')).toBe(6);
    expect(TeamScopePrecedencePolicy.getRank('Severity')).toBe(6);
    expect(decisive).toMatchObject({ id: 'severity-a', scopeType: 'Severity' });
  });
});
