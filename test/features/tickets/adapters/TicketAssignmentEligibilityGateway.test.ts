import { TicketAssignmentEligibilityGateway } from "@features/tickets/adapters/TicketAssignmentEligibilityGateway";
import type { ITicketCatalogGateway, ITicketTeamMemberOption } from "@features/tickets/contracts/ITicketDependencyGateways";

const member = (email: string, teamId = 7, isActive = true): ITicketTeamMemberOption => ({
  userId: email,
  userEmail: email,
  userName: email,
  activeTicketCount: 0,
  waitingTicketCount: 0,
  slaRiskCount: 0,
  totalOpenTickets: 0,
  teamId,
  isActive,
});

describe("TicketAssignmentEligibilityGateway", () => {
  const catalog = (members: readonly ITicketTeamMemberOption[], teams = [{ value: "7", label: "Team 7" }]) => ({
    getSupportTeams: async () => teams,
    getTeamMembers: async () => members,
  }) as Pick<ITicketCatalogGateway, "getSupportTeams" | "getTeamMembers">;

  it("allows only an active assignee and collaborators in the selected active Team", async () => {
    const gateway = new TicketAssignmentEligibilityGateway(catalog([
      member("agent@example.com"),
      member("collaborator@example.com"),
    ]));

    await expect(gateway.validate({
      teamId: 7,
      assigneeId: "AGENT@example.com",
      collaboratorIds: ["collaborator@example.com"],
    })).resolves.toEqual({ allowed: true });
  });

  it.each([
    { teams: [] as { value: string; label: string }[], members: [member("agent@example.com")], expected: "Assigned Team is inactive" },
    { teams: [{ value: "7", label: "Team 7" }], members: [member("agent@example.com", 7, false)], expected: "Primary assignee" },
    { teams: [{ value: "7", label: "Team 7" }], members: [member("agent@example.com")], expected: "Collaborator" },
  ])("denies an inactive Team or a person outside its active membership", async ({ teams, members, expected }) => {
    const gateway = new TicketAssignmentEligibilityGateway(catalog(members, teams));

    const decision = await gateway.validate({
      teamId: 7,
      assigneeId: "agent@example.com",
      collaboratorIds: ["outsider@example.com"],
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toContain(expected);
  });
});
