import { AdmTicketRoutingGateway } from "@features/supportRuntime/modules/AdmTicketRoutingGateway";
import type { ITeamRoutingResult } from "@features/supportOrganization/domain/models/RoutingContext";
import { RoutingService } from "@features/supportOrganization/services/RoutingService";

describe("AdmTicketRoutingGateway", () => {
  it("keeps parity with the ADM RoutingService for the same context", async () => {
    const scopeRepository = {
      getActiveTeamScopes: jest.fn().mockResolvedValue([{
        id: "11",
        teamId: "7",
        teamCode: "TEAM-NET",
        teamName: "Network Support",
        scopeType: "Customer",
        scopeValueKey: "CUST-01",
        priority: 10,
        isActive: true,
      }]),
    };
    const teamRepository = {
      getAllTeams: jest.fn().mockResolvedValue([{
        id: "7",
        teamCode: "TEAM-NET",
        teamName: "Network Support",
        region: "North",
        status: "Active",
        createdDate: "2026-08-01",
        modifiedDate: "2026-08-01",
      }]),
    };
    const routingService = new RoutingService(scopeRepository as any, teamRepository as any);
    const context = { customerKey: "CUST-01" };

    const adm = await routingService.suggestTeamForTicket(context);
    const tkt = await new AdmTicketRoutingGateway(routingService).suggestTeam(context);

    expect(tkt.suggestedTeam).toEqual(expect.objectContaining({
      teamId: Number(adm.suggestedTeam?.teamId),
      teamCode: adm.suggestedTeam?.teamCode,
      totalScore: adm.suggestedTeam?.totalScore,
      highestPriority: adm.suggestedTeam?.highestPriority,
      matchReasons: adm.suggestedTeam?.matchReasons,
    }));
    expect(tkt.isConflict).toBe(adm.isConflict);
    expect(tkt.requiresManualDispatch).toBe(adm.requiresManualDispatch);
  });

  it("maps the ADM result without running a second TKT scoring algorithm", async () => {
    const admResult: ITeamRoutingResult = {
      suggestedTeam: {
        teamId: "7",
        teamCode: "TEAM-NET",
        teamName: "Network Support",
        totalScore: 140,
        highestPriority: 10,
        matchedScopes: [],
        matchReasons: ["Khớp Khách hàng: CUST-01", "Khớp SLA: SLA-24H"],
      },
      rankedTeams: [{
        teamId: "7",
        teamCode: "TEAM-NET",
        teamName: "Network Support",
        totalScore: 140,
        highestPriority: 10,
        matchedScopes: [],
        matchReasons: ["Khớp Khách hàng: CUST-01", "Khớp SLA: SLA-24H"],
      }],
      isConflict: false,
      requiresManualDispatch: false,
    };
    const routingService = {
      suggestTeamForTicket: jest.fn().mockResolvedValue(admResult),
      getActiveTeamScopes: jest.fn(),
    } as unknown as RoutingService;
    const gateway = new AdmTicketRoutingGateway(routingService);

    const recommendation = await gateway.suggestTeam({
      customerKey: " CUST-01 ",
      projectKey: "PRJ-01",
      slaKey: "SLA-24H",
      severity: "High",
    });

    expect(routingService.suggestTeamForTicket).toHaveBeenCalledWith({
      customerKey: "CUST-01",
      projectKey: "PRJ-01",
      technologyKey: undefined,
      region: undefined,
      slaKey: "SLA-24H",
      severity: "High",
    });
    expect(recommendation).toEqual({
      suggestedTeam: {
        teamId: 7,
        teamCode: "TEAM-NET",
        teamName: "Network Support",
        totalScore: 140,
        highestPriority: 10,
        matchReasons: ["Khớp Khách hàng: CUST-01", "Khớp SLA: SLA-24H"],
      },
      rankedTeams: [{
        teamId: 7,
        teamCode: "TEAM-NET",
        teamName: "Network Support",
        totalScore: 140,
        highestPriority: 10,
        matchReasons: ["Khớp Khách hàng: CUST-01", "Khớp SLA: SLA-24H"],
      }],
      isConflict: false,
      requiresManualDispatch: false,
      conflictReason: undefined,
    });
  });

  it("rejects an invalid ADM TeamId instead of leaking a string identifier into TKT", async () => {
    const routingService = {
      suggestTeamForTicket: jest.fn().mockResolvedValue({
        suggestedTeam: undefined,
        rankedTeams: [{
          teamId: "TEAM-X",
          teamCode: "TEAM-X",
          teamName: "Invalid Team",
          totalScore: 10,
          highestPriority: 1,
          matchedScopes: [],
          matchReasons: [],
        }],
        isConflict: true,
        requiresManualDispatch: true,
      }),
      getActiveTeamScopes: jest.fn(),
    } as unknown as RoutingService;

    await expect(new AdmTicketRoutingGateway(routingService).suggestTeam({ customerKey: "CUST-01" }))
      .rejects.toThrow("invalid TeamId");
  });

  it("derives active Technology choices from ADM TeamScopes", async () => {
    const routingService = {
      suggestTeamForTicket: jest.fn(),
      getActiveTeamScopes: jest.fn().mockResolvedValue([
        { scopeType: "Technology", scopeValueKey: " reactjs " },
        { scopeType: "Technology", scopeValueKey: "REACTJS" },
        { scopeType: "Technology", scopeValueKey: "dotnet" },
        { scopeType: "Customer", scopeValueKey: "CUST-01" },
      ]),
    } as unknown as RoutingService;

    await expect(new AdmTicketRoutingGateway(routingService).listActiveTechnologies()).resolves.toEqual([
      { key: "DOTNET", label: "DOTNET" },
      { key: "REACTJS", label: "REACTJS" },
    ]);
  });

  it("lists allocated routing scopes with their highest configured priority", async () => {
    const routingService = {
      suggestTeamForTicket: jest.fn(),
      getActiveTeamScopes: jest.fn().mockResolvedValue([
        { scopeType: "Customer", scopeValueKey: "CUST-01", priority: 30 },
        { scopeType: "Customer", scopeValueKey: "CUST-01", priority: 10 },
        { scopeType: "Project", scopeValueKey: "PRJ-01", priority: 20 },
        { scopeType: "Default", priority: 1 },
      ]),
    } as unknown as RoutingService;

    await expect(new AdmTicketRoutingGateway(routingService).listActiveRoutingScopes()).resolves.toEqual([
      { type: "Customer", value: "CUST-01", label: "CUST-01", priority: 10 },
      { type: "Project", value: "PRJ-01", label: "PRJ-01", priority: 20 },
    ]);
  });
});
