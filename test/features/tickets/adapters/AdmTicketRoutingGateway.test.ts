import { AdmTicketRoutingGateway } from "@features/supportRuntime/modules/AdmTicketRoutingGateway";
import type { ITeamRoutingResult } from "@features/supportOrganization/domain/models/RoutingContext";
import { RoutingService } from "@features/supportOrganization/services/RoutingService";

describe("AdmTicketRoutingGateway", () => {
  it('maps candidate membership IDs and only valid canonical specialization/domain pairs', async () => {
    const service = {
      getAssignmentCandidates: jest.fn().mockResolvedValue([{ teamId: '7', employeeId: 'NV1',
        employeeName: 'Nguyễn Văn Minh', email: 'minh@example.com', domainIds: [1], specializationIds: [11, 99],
        supportCapabilities: [
          { domainId: 1, specializationId: 11, region: 'Miền Nam' },
          { domainId: 1, region: 'Miền Bắc' },
          { domainId: 99, specializationId: 11, region: 'Miền Trung' },
          { domainId: 1, specializationId: 99, region: 'Miền Trung' },
        ] }]),
      getActiveRoutingTaxonomy: jest.fn().mockResolvedValue({ technologies: [], domains: [{ id: 1, key: 'INFRA', text: 'Hạ tầng' }],
        specializations: [{ id: 11, key: 'NET', text: 'Mạng', domainId: 1, domainCode: 'INFRA' }] }),
    };
    await expect(new AdmTicketRoutingGateway(service as any).getAssignmentCandidates({ region: 'Miền Nam' })).resolves.toEqual([
      { teamId: 7, userId: 'NV1', userName: 'Nguyễn Văn Minh', userEmail: 'minh@example.com',
        domains: [{ id: 1, value: 'INFRA', label: 'Hạ tầng' }],
        supportCapabilities: [
          { domainKey: 'INFRA', specializationKey: 'NET', region: 'Miền Nam' },
          { domainKey: 'INFRA', specializationKey: undefined, region: 'Miền Bắc' },
        ],
        specializations: [{ id: 11, value: 'NET', label: 'Mạng', domainValue: 'INFRA', domainLabel: 'Hạ tầng' }] },
    ]);
    expect(service.getAssignmentCandidates).toHaveBeenCalledWith({ region: 'Miền Nam' });
  });
  it("exposes active ADM domains and specializations for the TKT assignment cascade", async () => {
    const routingService = {
      getActiveRoutingTaxonomy: jest.fn().mockResolvedValue({
        domains: [
          { id: 1, key: "INFRA", text: "Hạ tầng" },
          { id: 2, key: "APP", text: "Ứng dụng" },
        ],
        specializations: [
          { id: 11, key: "NET-DCN", text: "Data Center Network", domainId: 1, domainCode: "INFRA" },
          { id: 12, key: "APP-ERP", text: "ERP", domainId: 2, domainCode: "APP" },
        ],
        technologies: [],
      }),
    } as unknown as RoutingService;

    await expect(new AdmTicketRoutingGateway(routingService).getRoutingTaxonomy()).resolves.toEqual({ technologies: [],
      regions: [
        { value: "Miền Bắc", label: "Miền Bắc" },
        { value: "Miền Trung", label: "Miền Trung" },
        { value: "Miền Nam", label: "Miền Nam" },
        { value: "Toàn quốc", label: "Toàn quốc" },
      ],
      domains: [
        { id: 1, value: "INFRA", label: "Hạ tầng" },
        { id: 2, value: "APP", label: "Ứng dụng" },
      ],
      specializations: [
        { id: 11, value: "NET-DCN", label: "Data Center Network", domainValue: "INFRA", domainLabel: "Hạ tầng" },
        { id: 12, value: "APP-ERP", label: "ERP", domainValue: "APP", domainLabel: "Ứng dụng" },
      ],
    });
  });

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

  it("excludes legacy Domain and the new DomainRouting rules from the legacy option list", async () => {
    const routingService = {
      suggestTeamForTicket: jest.fn(),
      getActiveTeamScopes: jest.fn().mockResolvedValue([
        { scopeType: "Domain", scopeValueKey: "INFRA", priority: 35 },
        { scopeType: "DomainRouting", scopeValueKey: "INFRA", priority: 45 },
        { scopeType: "Region", scopeValueKey: "North", priority: 50 },
      ]),
    } as unknown as RoutingService;

    await expect(new AdmTicketRoutingGateway(routingService).listActiveRoutingScopes()).resolves.toEqual([
      { type: "Region", value: "North", label: "North", priority: 50 },
    ]);
  });
});
