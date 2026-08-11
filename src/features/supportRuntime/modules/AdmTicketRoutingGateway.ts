import type {
  ITicketRoutingContext,
  ITicketRoutingGateway,
  ITicketRoutingRecommendation,
  ITicketRoutingTeamMatch,
  ITicketTechnologyOption,
} from "@features/tickets/contracts/ITicketDependencyGateways";
import type { ITeamMatchScore } from "@features/supportOrganization/domain/models/RoutingContext";
import { RoutingService } from "@features/supportOrganization/services/RoutingService";

/** Maps the ADM-owned routing engine to the TKT consumer contract. */
export class AdmTicketRoutingGateway implements ITicketRoutingGateway {
  public constructor(private readonly routingService: RoutingService) {}

  public async listActiveTechnologies(): Promise<readonly ITicketTechnologyOption[]> {
    const scopes = await this.routingService.getActiveTeamScopes();
    const technologies = new Map<string, ITicketTechnologyOption>();
    scopes.forEach((scope) => {
      if (scope.scopeType !== "Technology" || !scope.scopeValueKey) return;
      const key = scope.scopeValueKey.trim().toUpperCase();
      if (key && !technologies.has(key)) technologies.set(key, { key, label: key });
    });
    return Array.from(technologies.values()).sort((left, right) => left.label.localeCompare(right.label));
  }

  public async suggestTeam(context: ITicketRoutingContext): Promise<ITicketRoutingRecommendation> {
    const result = await this.routingService.suggestTeamForTicket({
      customerKey: normalize(context.customerKey),
      projectKey: normalize(context.projectKey),
      technologyKey: normalize(context.technologyKey),
      region: normalize(context.region),
      slaKey: normalize(context.slaKey),
      severity: normalize(context.severity),
    });
    const rankedTeams = result.rankedTeams.map(mapTeamMatch);
    const suggestedTeam = result.suggestedTeam
      ? mapTeamMatch(result.suggestedTeam)
      : undefined;
    return {
      suggestedTeam,
      rankedTeams,
      isConflict: result.isConflict,
      requiresManualDispatch: result.requiresManualDispatch,
      conflictReason: result.conflictReason,
    };
  }
}

function mapTeamMatch(match: ITeamMatchScore): ITicketRoutingTeamMatch {
  const teamId = Number(match.teamId);
  if (!Number.isInteger(teamId) || teamId <= 0) {
    throw new Error(`ADM routing returned invalid TeamId '${match.teamId}'.`);
  }
  return {
    teamId,
    teamCode: match.teamCode,
    teamName: match.teamName,
    totalScore: match.totalScore,
    highestPriority: match.highestPriority,
    matchReasons: [...match.matchReasons],
  };
}

function normalize(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}
