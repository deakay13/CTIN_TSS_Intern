import { ITeamScope, ScopeType } from '../models/TeamScope';
import { ITicketRoutingContext, ITeamMatchScore } from '../models/RoutingContext';
import { normalizeTeamRegionKey, ROUTING_SCOPE_WEIGHTS } from '../../constants';
import { TeamScopePrecedencePolicy } from './TeamScopePrecedencePolicy';

export interface ISupportTeamSimple {
  id: string;
  teamCode: string;
  teamName: string;
  isActive: boolean;
}

type ISpecificTeamScope = ITeamScope & {
  scopeType: Exclude<ScopeType, 'Default'>;
};

export class TeamScopeMatcher {
  public static matchAndRankTeams(
    teams: ISupportTeamSimple[],
    scopes: ITeamScope[],
    context: ITicketRoutingContext
  ): ITeamMatchScore[] {
    const activeTeams = teams.filter(t => t.isActive);
    const activeScopes = scopes.filter(s => s.isActive);

    const specificResults = this.matchSpecificScopes(activeTeams, activeScopes, context);
    if (specificResults.length > 0) {
      return specificResults.sort(this.compareMatches);
    }

    return this.buildDefaultFallbacks(activeTeams, activeScopes).sort(this.compareMatches);
  }

  private static matchSpecificScopes(
    activeTeams: ISupportTeamSimple[],
    activeScopes: ITeamScope[],
    context: ITicketRoutingContext
  ): ITeamMatchScore[] {
    const specificScopes = activeScopes.filter(
      (scope): scope is ISpecificTeamScope => scope.scopeType !== 'Default'
    );
    const results: ITeamMatchScore[] = [];

    for (const team of activeTeams) {
      const teamScopes = specificScopes.filter(scope => scope.teamId === team.id);
      let totalScore = 0;
      let highestPriority = Number.MAX_SAFE_INTEGER;
      const matchedScopes: ISpecificTeamScope[] = [];
      const matchReasons: string[] = [];

      for (const scope of teamScopes) {
        const reasonLabel = this.getSpecificMatchReason(scope, context);
        if (reasonLabel) {
          totalScore += ROUTING_SCOPE_WEIGHTS[scope.scopeType];
          if (scope.priority < highestPriority) {
            highestPriority = scope.priority;
          }
          matchedScopes.push(scope);
          matchReasons.push(reasonLabel);
        }
      }

      if (matchedScopes.length > 0) {
        const decisiveScope = TeamScopePrecedencePolicy.getDecisiveScope(matchedScopes);
        results.push({
          teamId: team.id,
          teamCode: team.teamCode,
          teamName: team.teamName,
          totalScore,
          highestPriority: decisiveScope.priority,
          effectiveScopeType: decisiveScope.scopeType,
          precedenceRank: TeamScopePrecedencePolicy.getRank(decisiveScope.scopeType),
          matchedScopes,
          matchReasons
        });
      }
    }

    return results;
  }

  private static buildDefaultFallbacks(
    activeTeams: ISupportTeamSimple[],
    activeScopes: ITeamScope[]
  ): ITeamMatchScore[] {
    return activeTeams.reduce<ITeamMatchScore[]>((fallbacks, team) => {
      const defaultScopes = activeScopes.filter(
        scope => scope.teamId === team.id && scope.scopeType === 'Default'
      );

      if (defaultScopes.length > 0) {
        const decisiveScope = TeamScopePrecedencePolicy.getDecisiveScope(defaultScopes);
        fallbacks.push({
          teamId: team.id,
          teamCode: team.teamCode,
          teamName: team.teamName,
          totalScore: 0,
          highestPriority: decisiveScope.priority,
          effectiveScopeType: decisiveScope.scopeType,
          precedenceRank: TeamScopePrecedencePolicy.getRank(decisiveScope.scopeType),
          matchedScopes: defaultScopes,
          matchReasons: ['Quy tắc điều hướng mặc định (dự phòng)']
        });
      }

      return fallbacks;
    }, []);
  }

  private static getSpecificMatchReason(
    scope: ISpecificTeamScope,
    context: ITicketRoutingContext
  ): string | undefined {
    switch (scope.scopeType) {
      case 'Project':
        return context.projectKey && scope.scopeValueKey === context.projectKey
          ? `Khớp Dự án: ${scope.scopeValueKey}`
          : undefined;
      case 'Customer':
        return context.customerKey && scope.scopeValueKey === context.customerKey
          ? `Khớp Khách hàng: ${scope.scopeValueKey}`
          : undefined;
      case 'Technology':
        return context.technologyKey && scope.scopeValueKey === context.technologyKey
          ? `Khớp Công nghệ: ${scope.scopeValueKey}`
          : undefined;
      case 'Specialization':
        return context.specializationKey && scope.scopeValueKey === context.specializationKey
          ? `Khớp Chuyên môn: ${scope.scopeValueKey}`
          : undefined;
      case 'Domain':
        // Legacy group-profile data; never rank on it, even if old records
        // still carry an active flag in SharePoint.
        return undefined;
      case 'DomainRouting':
        return context.domainKey && scope.scopeValueKey?.toLowerCase() === context.domainKey.toLowerCase()
          ? `Khớp Lĩnh vực: ${scope.scopeValueKey}`
          : undefined;
      case 'Region':
        return context.region &&
          normalizeTeamRegionKey(scope.scopeValueKey) === normalizeTeamRegionKey(context.region)
          ? `Khớp Khu vực: ${scope.scopeValueKey}`
          : undefined;
      case 'SLA':
        return context.slaKey && scope.scopeValueKey === context.slaKey
          ? `Khớp SLA: ${scope.scopeValueKey}`
          : undefined;
      case 'Severity':
        return context.severity && scope.scopeValueKey === context.severity
          ? `Khớp Mức độ nghiêm trọng: ${scope.scopeValueKey}`
          : undefined;
    }
  }

  private static compareMatches(a: ITeamMatchScore, b: ITeamMatchScore): number {
    if (a.highestPriority !== b.highestPriority) {
      return a.highestPriority - b.highestPriority;
    }
    if (a.precedenceRank !== b.precedenceRank) {
      return a.precedenceRank - b.precedenceRank;
    }
    return a.teamCode.localeCompare(b.teamCode);
  }
}
