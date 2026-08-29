import * as React from "react";
import { act, create } from "react-test-renderer";

import { useTicketScopeRecommendationVM } from "@features/tickets/viewmodels/useTicketScopeRecommendationVM";

describe("useTicketScopeRecommendationVM", () => {
  it("prefers an eligible active PrimaryLeader before workload ranking", async () => {
    let vm: ReturnType<typeof useTicketScopeRecommendationVM> | undefined;
    const routingAdapter = {
      suggestTeam: jest.fn().mockResolvedValue({
        suggestedTeam: { teamId: 7 },
        rankedTeams: [{ teamId: 7, eligibleMemberIds: ["leader@ctin.vn", "specialist@ctin.vn"] }],
        isConflict: false,
        requiresManualDispatch: false,
      }),
    } as any;
    const catalogAdapter = {
      loadTeamMembers: jest.fn().mockResolvedValue([
        {
          userId: "specialist@ctin.vn",
          userName: "Specialist",
          userEmail: "specialist@ctin.vn",
          roleInTeam: "Member",
          activeTicketCount: 0,
          waitingTicketCount: 0,
          slaRiskCount: 0,
          totalOpenTickets: 0,
          teamId: 7,
          isActive: true,
        },
        {
          userId: "leader@ctin.vn",
          userName: "Leader",
          userEmail: "leader@ctin.vn",
          roleInTeam: "PrimaryLeader",
          activeTicketCount: 3,
          waitingTicketCount: 0,
          slaRiskCount: 1,
          totalOpenTickets: 3,
          teamId: 7,
          isActive: true,
        },
      ]),
    } as any;
    const routingContext = {
      region: "Miền Nam",
      domainKey: "INFRA",
      specializationKey: "NET-DCN",
    };
    const Harness: React.FC = () => {
      vm = useTicketScopeRecommendationVM({
        routingAdapter,
        catalogAdapter,
        routingContext,
      });
      return null;
    };

    await act(async () => {
      create(<Harness />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(vm?.suggestedMember?.userEmail).toBe("leader@ctin.vn");
  });

  it("does not suggest an assignee when ADM explicitly returns no eligible members", async () => {
    let vm: ReturnType<typeof useTicketScopeRecommendationVM> | undefined;
    const routingAdapter = {
      suggestTeam: jest.fn().mockResolvedValue({
        suggestedTeam: { teamId: 7, eligibleMemberIds: [] },
        rankedTeams: [{ teamId: 7, eligibleMemberIds: [] }],
        isConflict: false,
        requiresManualDispatch: false,
      }),
    } as any;
    const catalogAdapter = {
      loadTeamMembers: jest.fn().mockResolvedValue([{
        userId: "leader@ctin.vn",
        userName: "Leader",
        userEmail: "leader@ctin.vn",
        roleInTeam: "PrimaryLeader",
        activeTicketCount: 0,
        waitingTicketCount: 0,
        slaRiskCount: 0,
        totalOpenTickets: 0,
        teamId: 7,
        isActive: true,
      }]),
    } as any;
    const Harness: React.FC = () => {
      vm = useTicketScopeRecommendationVM({
        routingAdapter,
        catalogAdapter,
        routingContext: {
          region: "Miền Nam",
          domainKey: "INFRA",
          specializationKey: "NET-DCN",
        },
      });
      return null;
    };

    await act(async () => {
      create(<Harness />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(vm?.suggestedMember).toBeUndefined();
  });
});
