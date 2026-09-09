import type {
  ITicketAssignmentEligibilityDecision,
  ITicketAssignmentEligibilityGateway,
  ITicketCatalogGateway,
  ITicketTeamMemberOption,
  ITicketRoutingGateway,
} from "../contracts/ITicketDependencyGateways";
import { validateAssignmentCapability } from './validateAssignmentCapability';

type AssignmentCatalog = Pick<ITicketCatalogGateway, "getSupportTeams" | "getTeamMembers">;

const normalizeIdentity = (value: string): string => value.trim().toLowerCase();

const matchesIdentity = (member: ITicketTeamMemberOption, identity: string): boolean => {
  const normalized = normalizeIdentity(identity);
  return member.isActive && [member.userId, member.userEmail]
    .some((candidate) => normalizeIdentity(candidate) === normalized);
};

export class TicketAssignmentEligibilityGateway implements ITicketAssignmentEligibilityGateway {
  public constructor(
    private readonly catalog: AssignmentCatalog,
    private readonly routingGateway?: ITicketRoutingGateway,
  ) {}

  public async validate(input: {
    readonly teamId: number;
    readonly assigneeId: string;
    readonly collaboratorIds: readonly string[];
    readonly routingRegion?: string;
    readonly routingProjectKey?: string;
    readonly routingDomainKey?: string;
    readonly routingSpecializationKey?: string;
    readonly routingTechnologyKey?: string;
  }): Promise<ITicketAssignmentEligibilityDecision> {
    if (!this.catalog.getSupportTeams || !this.catalog.getTeamMembers) {
      throw new Error("Ticket assignment eligibility catalog is not configured.");
    }

    const teams = await this.catalog.getSupportTeams();
    if (!teams.some((team) => Number(team.value) === input.teamId)) {
      return { allowed: false, reason: "Assigned Team is inactive or unavailable." };
    }

    const members = await this.catalog.getTeamMembers(input.teamId);
    if (!members.some((member) => member.teamId === input.teamId && matchesIdentity(member, input.assigneeId))) {
      return { allowed: false, reason: "Primary assignee is not an active member of the selected Team." };
    }

    const collaborators = Array.from(new Set(input.collaboratorIds
      .map(normalizeIdentity)
      .filter((identity) => identity && identity !== normalizeIdentity(input.assigneeId))));
    const invalidCollaborator = collaborators.find((identity) =>
      !members.some((member) => member.teamId === input.teamId && matchesIdentity(member, identity)));
    if (invalidCollaborator) {
      return { allowed: false, reason: `Collaborator '${invalidCollaborator}' is not an active member of the selected Team.` };
    }

    const capabilityDecision = await validateAssignmentCapability(this.routingGateway, input);
    if (capabilityDecision) return capabilityDecision;
    const hasRoutingContext = Boolean(input.routingRegion && input.routingDomainKey);
    if (hasRoutingContext) {
      if (!this.routingGateway) {
        return { allowed: false, reason: "Nguồn định tuyến để kiểm tra Chuyên môn Ticket chưa được cấu hình." };
      }
      const recommendation = await this.routingGateway.suggestTeam({
        region: input.routingRegion,
        projectKey: input.routingProjectKey,
        domainKey: input.routingDomainKey,
        specializationKey: input.routingSpecializationKey,
        technologyKey: input.routingTechnologyKey,
      });
      if (recommendation.requiresManualDispatch) return { allowed: false, reason: recommendation.conflictReason || "Chưa xác minh được năng lực theo tiêu chí đã chọn." };
      const match = recommendation.rankedTeams.find((team) => team.teamId === input.teamId);
      if (!match || !match.eligibleMemberIds?.length) {
        return { allowed: false, reason: "Nhóm được chọn không có nhân sự đủ năng lực Lĩnh vực/Chuyên môn theo yêu cầu của Ticket." };
      }
      const eligibleIdentities = new Set(match.eligibleMemberIds.map(normalizeIdentity));
      const assigneeIdentity = normalizeIdentity(input.assigneeId);
      if (!eligibleIdentities.has(assigneeIdentity)) {
        return { allowed: false, reason: `Nhân sự '${assigneeIdentity}' không đủ năng lực xử lý Lĩnh vực/Chuyên môn của Ticket trong nhóm được chọn.` };
      }
    }

    return { allowed: true };
  }
}
