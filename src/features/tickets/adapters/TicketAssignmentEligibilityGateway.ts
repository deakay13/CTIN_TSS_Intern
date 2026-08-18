import type {
  ITicketAssignmentEligibilityDecision,
  ITicketAssignmentEligibilityGateway,
  ITicketCatalogGateway,
  ITicketTeamMemberOption,
} from "../contracts/ITicketDependencyGateways";

type AssignmentCatalog = Pick<ITicketCatalogGateway, "getSupportTeams" | "getTeamMembers">;

const normalizeIdentity = (value: string): string => value.trim().toLowerCase();

const matchesIdentity = (member: ITicketTeamMemberOption, identity: string): boolean => {
  const normalized = normalizeIdentity(identity);
  return member.isActive && [member.userId, member.userEmail]
    .some((candidate) => normalizeIdentity(candidate) === normalized);
};

export class TicketAssignmentEligibilityGateway implements ITicketAssignmentEligibilityGateway {
  public constructor(private readonly catalog: AssignmentCatalog) {}

  public async validate(input: {
    readonly teamId: number;
    readonly assigneeId: string;
    readonly collaboratorIds: readonly string[];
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

    return { allowed: true };
  }
}
