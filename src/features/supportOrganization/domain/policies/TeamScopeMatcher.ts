import { ITeamScope, ScopeType } from '../models/TeamScope';
import { ITicketRoutingContext, ITeamMatchScore } from '../models/RoutingContext';
import { formatTeamRegionText } from '../../constants';

export interface ISupportTeamSimple {
  id: string;
  teamCode: string;
  teamName: string;
  isActive: boolean;
}

export class TeamScopeMatcher {
  private static readonly WEIGHT_TABLE: Record<ScopeType, number> = {
    Project: 100,
    Customer: 90,
    Technology: 70,
    Region: 50,
    SLA: 40,
    Severity: 30,
    Default: 1
  };

  public static matchAndRankTeams(
    teams: ISupportTeamSimple[],
    scopes: ITeamScope[],
    context: ITicketRoutingContext
  ): ITeamMatchScore[] {
    const activeTeams = teams.filter(t => t.isActive);
    const activeScopes = scopes.filter(s => s.isActive);
    const results: ITeamMatchScore[] = [];

    for (const team of activeTeams) {
      const teamScopes = activeScopes.filter(s => s.teamId === team.id);
      let totalScore = 0;
      let highestPriority = Number.MAX_SAFE_INTEGER;
      const matchedScopes: ITeamScope[] = [];
      const matchReasons: string[] = [];

      for (const scope of teamScopes) {
        let isMatch = false;
        let reasonLabel = '';

        switch (scope.scopeType) {
          case 'Project':
            if (context.projectKey && scope.scopeValueKey === context.projectKey) {
              isMatch = true;
              reasonLabel = `Khớp Dự án: ${scope.scopeValueKey}`;
            }
            break;
          case 'Customer':
            if (context.customerKey && scope.scopeValueKey === context.customerKey) {
              isMatch = true;
              reasonLabel = `Khớp Khách hàng: ${scope.scopeValueKey}`;
            }
            break;
          case 'Technology':
            if (context.technologyKey && scope.scopeValueKey === context.technologyKey) {
              isMatch = true;
              reasonLabel = `Khớp Công nghệ: ${scope.scopeValueKey}`;
            }
            break;
          case 'Region':
            if (
              context.region &&
              (scope.scopeValueKey === context.region ||
                formatTeamRegionText(scope.scopeValueKey) === formatTeamRegionText(context.region))
            ) {
              isMatch = true;
              reasonLabel = `Khớp Khu vực: ${scope.scopeValueKey}`;
            }
            break;
          case 'SLA':
            if (context.slaKey && scope.scopeValueKey === context.slaKey) {
              isMatch = true;
              reasonLabel = `Khớp SLA: ${scope.scopeValueKey}`;
            }
            break;
          case 'Severity':
            if (context.severity && scope.scopeValueKey === context.severity) {
              isMatch = true;
              reasonLabel = `Khớp Mức độ nghiêm trọng: ${scope.scopeValueKey}`;
            }
            break;
          case 'Default':
            isMatch = true;
            reasonLabel = 'Quy tắc điều hướng Mặc định (Default Fallback)';
            break;
        }

        if (isMatch) {
          const weight = this.WEIGHT_TABLE[scope.scopeType] || 0;
          totalScore += weight;
          if (scope.priority < highestPriority) {
            highestPriority = scope.priority;
          }
          matchedScopes.push(scope);
          matchReasons.push(reasonLabel);
        }
      }

      if (matchedScopes.length > 0) {
        results.push({
          teamId: team.id,
          teamCode: team.teamCode,
          teamName: team.teamName,
          totalScore,
          highestPriority: highestPriority === Number.MAX_SAFE_INTEGER ? 999 : highestPriority,
          matchedScopes,
          matchReasons
        });
      }
    }

    return results.sort((a, b) => {
      if (b.totalScore !== a.totalScore) {
        return b.totalScore - a.totalScore;
      }
      return a.highestPriority - b.highestPriority;
    });
  }
}
