import { TeamScopeMatcher } from '../../../../../src/features/supportOrganization/domain/policies/TeamScopeMatcher';
import { RoutingConflictDetector } from '../../../../../src/features/supportOrganization/domain/policies/RoutingConflictDetector';
import type { ITeamScope } from '../../../../../src/features/supportOrganization/domain/models/TeamScope';

describe('routing Specialization and Technology', () => {
  const teams = [
    { id: 'technology', teamCode: 'TEAM_TECH', teamName: 'Đội Công nghệ', isActive: true },
    { id: 'specialization', teamCode: 'TEAM_SPEC', teamName: 'Đội Chuyên môn', isActive: true },
  ];

  const scopes: ITeamScope[] = [
    { id: 'technology', teamId: 'technology', teamCode: 'TEAM_TECH', scopeType: 'Technology', scopeValueKey: 'SYS-SRV-OS-LINUX', priority: 30, isActive: true },
    { id: 'specialization', teamId: 'specialization', teamCode: 'TEAM_SPEC', scopeType: 'Specialization', scopeValueKey: 'SYS-SRV-OS', priority: 30, isActive: true },
  ];

  it('matches both taxonomy-backed context keys and ranks Technology before Specialization at equal priority', () => {
    const ranked = TeamScopeMatcher.matchAndRankTeams(teams, scopes, {
      technologyKey: 'SYS-SRV-OS-LINUX',
      specializationKey: 'SYS-SRV-OS',
    });

    expect(ranked.map((item) => item.teamCode)).toEqual(['TEAM_TECH', 'TEAM_SPEC']);
    expect(ranked.map((item) => item.effectiveScopeType)).toEqual(['Technology', 'Specialization']);
    expect(ranked.map((item) => item.precedenceRank)).toEqual([2, 3]);
  });

  it('uses equal priority and precedence—not display score—to decide a routing conflict', () => {
    const ranked = TeamScopeMatcher.matchAndRankTeams(
      [
        { id: 'a', teamCode: 'TEAM_A', teamName: 'Đội A', isActive: true },
        { id: 'b', teamCode: 'TEAM_B', teamName: 'Đội B', isActive: true },
      ],
      [
        { id: 'a-project', teamId: 'a', teamCode: 'TEAM_A', scopeType: 'Project', scopeValueKey: 'PRJ-1', priority: 10, isActive: true },
        { id: 'b-project', teamId: 'b', teamCode: 'TEAM_B', scopeType: 'Project', scopeValueKey: 'PRJ-1', priority: 10, isActive: true },
      ],
      { projectKey: 'PRJ-1' },
    );

    const result = RoutingConflictDetector.evaluateRoutingResult(ranked);
    expect(result).toMatchObject({ isConflict: true, requiresManualDispatch: true });
    expect(result.conflictReason).toContain('quy tắc Dự án');
  });
});
