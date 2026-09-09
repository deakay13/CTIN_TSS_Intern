import type {
  ITicketRoutingContext,
  ITicketRoutingGateway,
  ITicketRoutingRecommendation,
  ITicketRoutingTeamMatch,
  ITicketRoutingScopeOption,
  ITicketRoutingTaxonomy,
  ITicketAssignmentCandidate,
} from "@features/tickets/contracts/ITicketDependencyGateways";
import type { ITeamMatchScore } from "@features/supportOrganization/domain/models/RoutingContext";
import { TEAM_REGIONS } from "@features/supportOrganization/constants";
import { RoutingService } from "@features/supportOrganization/services/RoutingService";

/** Maps the ADM-owned routing engine to the TKT consumer contract. */
export class AdmTicketRoutingGateway implements ITicketRoutingGateway {
  public constructor(private readonly routingService: RoutingService) {}

  public async getAssignmentCandidates(context: ITicketRoutingContext): Promise<readonly ITicketAssignmentCandidate[]> {
    const [candidates, taxonomy] = await Promise.all([
      this.routingService.getAssignmentCandidates(context), this.getRoutingTaxonomy(),
    ]);
    return candidates.map((candidate) => {
      const teamId = Number(candidate.teamId);
      if (!Number.isInteger(teamId) || teamId <= 0) throw new Error('Mã nhóm ứng viên không hợp lệ.');
      return { teamId, userId: candidate.employeeId, userEmail: candidate.email,
        userName: candidate.employeeName,
        domains: taxonomy.domains.filter((item) => candidate.domainIds?.includes(item.id)),
        supportCapabilities: (candidate.supportCapabilities || []).flatMap((capability) => {
          const domain = taxonomy.domains.find((item) => item.id === capability.domainId);
          const specialization = taxonomy.specializations.find((item) => item.id === capability.specializationId
            && item.domainValue === domain?.value);
          if (!domain || (capability.specializationId !== undefined && !specialization)) return [];
          return [{ domainKey: domain.value, specializationKey: specialization?.value, region: capability.region }];
        }),
        specializations: taxonomy.specializations.filter((item) => candidate.specializationIds.includes(item.id)) };
    });
  }

  public async listActiveRoutingScopes(): Promise<readonly ITicketRoutingScopeOption[]> {
    const scopes = await this.routingService.getActiveTeamScopes();
    const options = new Map<string, ITicketRoutingScopeOption>();
    scopes.forEach((scope) => {
      if (
        scope.scopeType === "Default" ||
        scope.scopeType === "Technology" ||
        scope.scopeType === "Specialization" ||
        scope.scopeType === "Domain" ||
        scope.scopeType === "DomainRouting" ||
        !scope.scopeValueKey
      ) return;
      const value = scope.scopeValueKey.trim();
      if (!value) return;
      const key = `${scope.scopeType}:${value.toUpperCase()}`;
      const existing = options.get(key);
      if (!existing || scope.priority < existing.priority) {
        options.set(key, { type: scope.scopeType, value, label: value, priority: scope.priority });
      }
    });
    return Array.from(options.values()).sort((left, right) =>
      left.type.localeCompare(right.type) || left.priority - right.priority || left.label.localeCompare(right.label));
  }

  public async getRoutingTaxonomy(): Promise<ITicketRoutingTaxonomy> {
    const taxonomy = await this.routingService.getActiveRoutingTaxonomy();
    const domains = taxonomy.domains.map((domain) => ({
      id: domain.id,
      value: domain.key,
      label: domain.text,
    }));
    const domainLabels = new Map(domains.map((domain) => [domain.value.toUpperCase(), domain.label]));
    const specializations = taxonomy.specializations
      .filter((specialization) => domainLabels.has(specialization.domainCode.toUpperCase()))
      .map((specialization) => ({
        id: specialization.id,
        value: specialization.key,
        label: specialization.text,
        domainValue: specialization.domainCode,
        domainLabel: domainLabels.get(specialization.domainCode.toUpperCase()) || specialization.domainCode,
      }));
    const specializationLabels = new Map(specializations.map((spec) => [spec.value.toUpperCase(), spec.label]));
    return {
      regions: [TEAM_REGIONS.NORTH, TEAM_REGIONS.CENTRAL, TEAM_REGIONS.SOUTH, TEAM_REGIONS.ALL]
        .map((region) => ({ value: region, label: region })),
      domains,
      specializations,
      technologies: taxonomy.technologies
        .filter((technology) => specializationLabels.has(technology.specializationCode.toUpperCase())
          && domainLabels.has(technology.domainCode.toUpperCase()))
        .map((technology) => ({
          id: technology.id,
          value: technology.key,
          label: technology.text,
          specializationValue: technology.specializationCode,
          specializationLabel: specializationLabels.get(technology.specializationCode.toUpperCase()) || technology.specializationCode,
          domainValue: technology.domainCode,
          domainLabel: domainLabels.get(technology.domainCode.toUpperCase()) || technology.domainCode,
        })),
    };
  }

  public async suggestTeam(context: ITicketRoutingContext): Promise<ITicketRoutingRecommendation> {
    const result = await this.routingService.suggestTeamForTicket({
      customerKey: normalize(context.customerKey),
      projectKey: normalize(context.projectKey),
      region: normalize(context.region),
      slaKey: normalize(context.slaKey),
      severity: normalize(context.severity),
      domainKey: normalize(context.domainKey),
      specializationKey: normalize(context.specializationKey),
      technologyKey: normalize(context.technologyKey),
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
    eligibleMemberIds: match.eligibleMemberIds ? [...match.eligibleMemberIds] : undefined,
    eligibleMemberCount: match.eligibleMemberCount,
  };
}

function normalize(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}
