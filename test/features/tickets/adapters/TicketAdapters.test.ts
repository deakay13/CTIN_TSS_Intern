import { buildTicketListFilter } from "@features/tickets/adapters/sharepointAdapter/TicketListFilterBuilder";
import { mapReadModelToQueueItem, mapReadModelToTicket } from "@features/tickets/adapters/TicketUiReadModelMapper";
import { loadOperationalSla, relationFromSlaError } from "@features/tickets/adapters/TicketOperationalSlaLoader";
import { readFileSync } from "fs";
import { join } from "path";
import { SharePointTicketAssignmentEligibilityGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketAssignmentEligibilityGateway";
import { TicketAssignmentEligibilityGateway } from "@features/tickets/adapters/TicketAssignmentEligibilityGateway";
import type { ITicketCatalogGateway, ITicketTeamMemberOption } from "@features/tickets/contracts/ITicketDependencyGateways";
import { TICKET_FIELDS } from "@features/tickets/config/ticketSharePointSchema";
import { mapSharePointTicket } from "@features/tickets/adapters/sharepointAdapter/TicketSharePointMapper";
import { serializeTicketUpdate } from "@features/tickets/adapters/sharepointAdapter/TicketSharePointSerializer";
import { FORM_RESPONSE_FIELDS } from "@features/dynamicForms/repositories/frmSharePointSchema";
import { mapFormResponseItem } from "@features/dynamicForms/repositories/mappers/formResponseMapper";
import { serializeFormResponse } from "@features/dynamicForms/repositories/serializers/formResponseSerializer";
import { SharePointTicketMasterDataGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketMasterDataGateway";
import { isTicketAssignmentUnchanged } from "@features/tickets/viewmodels/useTicketAssignmentVM";

describe("Tickets - Adapters & Gateways Suite", () => {
  it("keeps an existing assignment valid when only other Ticket fields are edited", () => {
    const ticket = {
      assignedTeamId: 7,
      assigneeEmail: "agent@ctin.vn",
      domainKey: "INFRA",
      specializationKey: "NETWORK",
      participants: [{ email: "helper@ctin.vn", role: "Collaborator", isActive: true }],
    } as any;

    expect(isTicketAssignmentUnchanged(ticket, {
      assignedTeamId: "7",
      primaryAssigneeId: "AGENT@ctin.vn",
      collaboratorIds: ["HELPER@ctin.vn"],
      routingDomainKey: "INFRA",
      routingSpecializationKey: "NETWORK",
      routingTechnologyKey: "",
    })).toBe(true);
    expect(isTicketAssignmentUnchanged(ticket, {
      assignedTeamId: "7",
      primaryAssigneeId: "other@ctin.vn",
      collaboratorIds: ["helper@ctin.vn"],
      routingDomainKey: "INFRA",
      routingSpecializationKey: "NETWORK",
      routingTechnologyKey: "",
    })).toBe(false);
  });

  describe("TicketListFilterBuilder", () => {
    it("uses canonical fields and escapes OData string values", () => {
      expect(buildTicketListFilter({ status: ["New", "InProgress"], customerId: 4, search: "O'Brien" } as any))
        .toBe("(Status eq 'New' or Status eq 'InProgress') and CustomerIdId eq 4 and (substringof('O''Brien',TicketCode) or substringof('O''Brien',Subject) or substringof('O''Brien',RequesterEmail) or substringof('O''Brien',CustomerCode) or substringof('O''Brien',ProjectCode) or substringof('O''Brien',DeviceCode) or substringof('O''Brien',SerialNumber))");
    });
  });

  describe("TicketUiReadModelMapper", () => {
    it("preserves canonical ticket data without presentation fallbacks", () => {
      const model = {
        id: 7, ticketCode: "TSS-7", source: "Manual", status: "InProgress", subject: "Network", description: "Down",
        requesterEmail: "requester@ctin.vn", severityId: 2, severityCode: "SVRT-04", severityLevel: "Critical",
        projectId: 3, customerId: 4, priority: "P1", ticketType: "Incident",
        primaryAssigneeName: "Nguyễn Văn Kỹ Sư",
        slaSnapshot: { state: "AtRisk" }, version: "9",
      } as any;
      expect(mapReadModelToTicket(model)).toMatchObject({
        id: 7,
        ticketNumber: "TSS-7",
        status: "InProgress",
        requesterEmail: "requester@ctin.vn",
        assigneeName: "Nguyễn Văn Kỹ Sư",
        severity: "SVRT-04",
        severityLevel: "Critical",
      });
      expect(mapReadModelToQueueItem(model)).toMatchObject({ ticketNumber: "TSS-7", slaState: "AtRisk", slaElapsedPercent: undefined });
    });
  });

  describe("TicketOperationalSlaLoader", () => {
    const ticket = { id: 11 } as any;

    it("returns Missing when no Ticket SLA row exists", async () => {
      await expect(loadOperationalSla({ get: jest.fn().mockResolvedValue(undefined) } as any, ticket))
        .resolves.toMatchObject({ state: "Missing" });
    });

    it("classifies invalid SLA relation errors separately from unavailable transport", () => {
      expect(relationFromSlaError(new Error("SLA definition was not found")).state).toBe("Invalid");
      expect(relationFromSlaError(new Error("network timeout")).state).toBe("Unavailable");
    });
  });

  describe("TKT legacy workflow isolation", () => {
    it("does not expose the mutation service or its command contracts from the production barrel", () => {
      const barrel = readFileSync(
        join(process.cwd(), "src/features/tickets/index.ts"),
        "utf8",
      );
      expect(barrel).not.toContain("default as TicketWorkflowService");
      expect(barrel).not.toMatch(/from "\.\/services\/TicketWorkflowService";[\s\S]*?ICloseTicketCommand/);
      expect(barrel).toContain("TicketCommandService");
    });
  });

  describe("SharePointTicketAssignmentEligibilityGateway", () => {
    const createGateway = () => new SharePointTicketAssignmentEligibilityGateway({} as any);

    it("uses only Team, TeamMember and active Employee data for command eligibility", async () => {
      const gateway = createGateway() as any;
      gateway.getItems = jest.fn().mockResolvedValue({ items: [{ Id: 7, IsActive: true }] });
      gateway.getAllItems = jest.fn()
        .mockResolvedValueOnce([{ EmployeeId: { EMail: "agent@ctin.vn" } }])
        .mockResolvedValueOnce([{ Email: "agent@ctin.vn", IsTssActive: true }]);

      await expect(gateway.validate({ teamId: 7, assigneeId: "agent@ctin.vn", collaboratorIds: [] }))
        .resolves.toEqual({ allowed: true });
      expect(gateway.getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ filter: "Id eq 7 and IsActive eq 1" }));
      expect(gateway.getAllItems).toHaveBeenCalledTimes(2);
      expect(JSON.stringify(gateway.getAllItems.mock.calls)).not.toContain("TSS_Tickets");
      expect(JSON.stringify(gateway.getAllItems.mock.calls)).not.toContain("TSS_TicketSLA");
    });

    it("denies a Team member whose TSS employee record is inactive", async () => {
      const gateway = createGateway() as any;
      gateway.getItems = jest.fn().mockResolvedValue({ items: [{ Id: 7, IsActive: true }] });
      gateway.getAllItems = jest.fn()
        .mockResolvedValueOnce([{ EmployeeId: { EMail: "agent@ctin.vn" } }])
        .mockResolvedValueOnce([{ Email: "agent@ctin.vn", IsTssActive: false }]);

      await expect(gateway.validate({ teamId: 7, assigneeId: "agent@ctin.vn", collaboratorIds: [] }))
        .resolves.toMatchObject({ allowed: false });
    });
  });

  describe("TicketAssignmentEligibilityGateway", () => {
    const member = (email: string, teamId = 7, isActive = true): ITicketTeamMemberOption => ({
      userId: email, userEmail: email, userName: email, activeTicketCount: 0, waitingTicketCount: 0,
      slaRiskCount: 0, totalOpenTickets: 0, teamId, isActive,
    });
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

    it("requires only the primary assignee to match the Ticket specialization when routing context is supplied", async () => {
      const routingGateway = {
        suggestTeam: jest.fn().mockResolvedValue({
          suggestedTeam: { teamId: 7 },
          rankedTeams: [{ teamId: 7, eligibleMemberIds: ["agent@example.com"] }],
          isConflict: false,
          requiresManualDispatch: false,
        }),
      } as any;
      const gateway = new TicketAssignmentEligibilityGateway(
        catalog([member("agent@example.com"), member("collaborator@example.com")]),
        routingGateway,
      );

      await expect(gateway.validate({
        teamId: 7,
        assigneeId: "agent@example.com",
        collaboratorIds: [],
        routingRegion: "Miền Nam",
        routingDomainKey: "INFRA",
        routingSpecializationKey: "NET-DCN",
      })).resolves.toEqual({ allowed: true });

      await expect(gateway.validate({
        teamId: 7,
        assigneeId: "agent@example.com",
        collaboratorIds: ["collaborator@example.com"],
        routingRegion: "Miền Nam",
        routingDomainKey: "INFRA",
        routingSpecializationKey: "NET-DCN",
      })).resolves.toEqual({ allowed: true });

      await expect(gateway.validate({
        teamId: 7,
        assigneeId: "collaborator@example.com",
        collaboratorIds: [],
        routingRegion: "Miền Nam",
        routingDomainKey: "INFRA",
        routingSpecializationKey: "NET-DCN",
      })).resolves.toMatchObject({
        allowed: false,
        reason: expect.stringContaining("không có đúng Chuyên môn"),
      });
      expect(routingGateway.suggestTeam).toHaveBeenCalledWith(expect.objectContaining({
        region: "Miền Nam",
        domainKey: "INFRA",
        specializationKey: "NET-DCN",
      }));
    });

    it("allows an active manual dispatch when ADM cannot provide a specialization match", async () => {
      const routingGateway = {
        suggestTeam: jest.fn().mockResolvedValue({
          suggestedTeam: { teamId: 7 },
          rankedTeams: [],
          isConflict: true,
          requiresManualDispatch: true,
        }),
      } as any;
      const gateway = new TicketAssignmentEligibilityGateway(
        catalog([member("agent@example.com")]),
        routingGateway,
      );

      await expect(gateway.validate({
        teamId: 7,
        assigneeId: "agent@example.com",
        collaboratorIds: [],
        routingRegion: "Miền Nam",
        routingDomainKey: "INFRA",
        routingSpecializationKey: "NET-DCN",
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

  describe("TKT–FRM SharePoint closure response mapping", () => {
    it("maps the live lower-case Lookup internal name to the TKT read model", () => {
      const ticket = mapSharePointTicket({
        [TICKET_FIELDS.id]: 10,
        [TICKET_FIELDS.ticketNumber]: "TKT-10",
        [TICKET_FIELDS.subject]: "Network issue",
        [TICKET_FIELDS.source]: "Manual",
        [TICKET_FIELDS.status]: "InProgress",
        [TICKET_FIELDS.customerLookup]: { Id: 1, CustomerCode: "CUS-01" },
        [TICKET_FIELDS.projectLookup]: { Id: 2, ProjectCode: "PRJ-02" },
        [TICKET_FIELDS.severityLookup]: { Id: 3, SeverityCode: "SVRT-01" },
        [TICKET_FIELDS.closureFormResponseLookup]: { Id: 55 },
        [TICKET_FIELDS.createdAt]: "2026-08-07T00:00:00.000Z",
      });

      expect(ticket.closureFormResponseId).toBe(55);
      expect(ticket.severityCode).toBe("SVRT-01");
      expect(ticket.customerSnapshot?.code).toBe("CUS-01");
      expect(ticket.projectSnapshot?.code).toBe("PRJ-02");
    });

    it("serializes the generated SharePoint Lookup ID property", () => {
      expect(serializeTicketUpdate({ closureFormResponseId: 55 })).toEqual({
        [TICKET_FIELDS.closureFormResponseLookupId]: 55,
      });
    });

    it("keeps the FRM TicketId Lookup expanded and response identity authoritative", () => {
      const response = mapFormResponseItem({
        [FORM_RESPONSE_FIELDS.id]: 55,
        [FORM_RESPONSE_FIELDS.title]: "Ticket #10 - FRM-RESOLVE_2",
        [FORM_RESPONSE_FIELDS.created]: "2026-08-07T00:00:00.000Z",
        [FORM_RESPONSE_FIELDS.ticketId]: { Id: 10, TicketCode: "TKT-10" },
        [FORM_RESPONSE_FIELDS.templateCodeVersion]: "FRM-RESOLVE_2",
        [FORM_RESPONSE_FIELDS.responseJson]: JSON.stringify({
          schemaVersion: 2,
          template: { templateCode: "FRM-RESOLVE", version: 2, revisionLabel: "2.0", action: "Resolve", fields: [] },
          answers: { Evidence: "Fixed" },
        }),
        [FORM_RESPONSE_FIELDS.responseSummary]: "Evidence: Fixed",
      });

      expect(response.id).toBe("55");
      expect(response.ticketId).toBe(10);
      expect(serializeFormResponse({ ...response, id: "" })[FORM_RESPONSE_FIELDS.title]).toBe("Ticket #10 - FRM-RESOLVE_2");
    });
  });

  describe("SharePointTicketMasterDataGateway", () => {
    const context: any = {
      pageContext: { web: { absoluteUrl: "https://ctin.sharepoint.com/sites/tss" } },
      spHttpClient: {},
    };

    function arrangeGateway(project: { ServiceStartDate: string; ServiceEndDate: string; DeviceId?: { Id: number } | readonly { Id: number }[]; IsActive?: boolean }): SharePointTicketMasterDataGateway {
      const gateway = new SharePointTicketMasterDataGateway(context);
      jest.spyOn(gateway, "getItemById")
        .mockResolvedValueOnce({ Id: 66, CustomerCode: "VIETTEL-SG", CustomerName: "VIETTEL-SG", IsActive: true })
        .mockResolvedValueOnce({
          Id: 61,
          CustomerId: { Id: 66 },
          ProjectCode: "CONMEO",
          ProjectName: "conmeo1",
          DeviceId: project.DeviceId,
          ...project,
        })
        .mockResolvedValueOnce({ Id: 2, SeverityCode: "SEV-2", Level: "Medium" });
      jest.spyOn(gateway, "getFieldChoices")
        .mockResolvedValueOnce(["P2"])
        .mockResolvedValueOnce(["Incident"]);
      return gateway;
    }

    const input = {
      customerId: 66,
      projectId: 61,
      severityId: 2,
      priority: "P2",
      ticketType: "Incident",
    };

    it("validates an existing active Customer for an OutOfScope Ticket and returns its snapshot", async () => {
      const gateway = new SharePointTicketMasterDataGateway(context);
      const getItemById = jest.spyOn(gateway, "getItemById").mockResolvedValue({
        Id: 66,
        CustomerCode: "VIETTEL-SG",
        CustomerName: "VIETTEL-SG",
        IsActive: true,
      });

      await expect(gateway.validateCustomerAndSnapshot(66)).resolves.toEqual({
        id: 66,
        code: "VIETTEL-SG",
        name: "VIETTEL-SG",
      });
      expect(getItemById).toHaveBeenCalledWith(expect.any(String), 66, {
        select: ["Id", "CustomerCode", "CustomerName", "IsActive"],
      });
    });

    it("accepts a project within its valid service period", async () => {
      const gateway = arrangeGateway({
        ServiceStartDate: "2020-01-01T00:00:00.000Z",
        ServiceEndDate: "2099-12-31T23:59:59.000Z",
      });

      await expect(gateway.validateAndSnapshot(input)).resolves.toEqual(expect.objectContaining({
        customerId: 66,
        projectId: 61,
        projectCode: "CONMEO",
        projectName: "conmeo1",
      }));
    });

    it("accepts a project on its exact end date (DateOnly)", async () => {
      const today = new Date().toISOString().slice(0, 10);
      const gateway = arrangeGateway({
        ServiceStartDate: "2020-01-01",
        ServiceEndDate: today,
      });

      await expect(gateway.validateAndSnapshot(input)).resolves.toEqual(expect.objectContaining({
        customerId: 66,
        projectId: 61,
      }));
    });

    it("accepts a project after its service end date for the Out of scope SLA fallback", async () => {
      const gateway = arrangeGateway({
        ServiceStartDate: "2020-01-01T00:00:00.000Z",
        ServiceEndDate: "2021-01-01T00:00:00.000Z",
      });

      await expect(gateway.validateAndSnapshot(input)).resolves.toEqual(expect.objectContaining({
        customerId: 66,
        projectId: 61,
        projectCode: "CONMEO",
        projectName: "conmeo1",
      }));
    });

    it("rejects an explicitly inactive project even inside its service period", async () => {
      const gateway = arrangeGateway({
        ServiceStartDate: "2020-01-01T00:00:00.000Z",
        ServiceEndDate: "2099-12-31T23:59:59.000Z",
        IsActive: false,
      });

      await expect(gateway.validateAndSnapshot(input)).rejects.toMatchObject({
        message: "Project #61 is not active.",
        ticketContext: expect.objectContaining({ scope: "Project", projectCode: "CONMEO" }),
      });
    });

    it("rejects a project whose service period has not started", async () => {
      const gateway = arrangeGateway({
        ServiceStartDate: "2099-01-01T00:00:00.000Z",
        ServiceEndDate: "2099-12-31T23:59:59.000Z",
      });

      await expect(gateway.validateAndSnapshot(input)).rejects.toMatchObject({
        message: "Project #61 has not started its service period.",
        ticketContext: expect.objectContaining({
          scope: "Project",
          projectCode: "CONMEO",
          serviceStartDate: "2099-01-01T00:00:00.000Z",
          serviceEndDate: "2099-12-31T23:59:59.000Z",
        }),
      });
    });

    it("rejects when input device does not match Project.DeviceIdId", async () => {
      const gateway = arrangeGateway({
        ServiceStartDate: "2020-01-01",
        ServiceEndDate: "2099-12-31",
        DeviceId: { Id: 99 },
      });
      (gateway.getItemById as jest.Mock).mockResolvedValueOnce({
        Id: 100,
        DeviceCode: "DEV-100",
        DeviceName: "Other Device",
        Status: "Operating",
      });

      await expect(gateway.validateAndSnapshot({
        ...input,
        deviceId: 100,
      })).rejects.toMatchObject({
        message: "Device #100 does not belong to Project #61.",
        ticketContext: expect.objectContaining({
          scope: "Device",
          projectCode: "CONMEO",
          deviceCode: "DEV-100",
        }),
      });
    });

    it("accepts a device that belongs to Project.DeviceId LookupMulti", async () => {
      const gateway = arrangeGateway({
        ServiceStartDate: "2020-01-01",
        ServiceEndDate: "2099-12-31",
        DeviceId: [{ Id: 99 }, { Id: 100 }],
      });
      (gateway.getItemById as jest.Mock).mockResolvedValueOnce({
        Id: 100,
        DeviceCode: "DEV-100",
        DeviceName: "Second Device",
        SerialNumberNormalized: "SN-100",
        Status: "Operating",
      });

      await expect(gateway.validateAndSnapshot({
        ...input,
        deviceId: 100,
      })).resolves.toMatchObject({
        deviceId: 100,
        deviceCode: "DEV-100",
        deviceName: "Second Device",
      });
    });

    it("accepts a legacy Vietnamese operating device status", async () => {
      const gateway = arrangeGateway({
        ServiceStartDate: "2020-01-01",
        ServiceEndDate: "2099-12-31",
        DeviceId: [{ Id: 100 }],
      });
      (gateway.getItemById as jest.Mock).mockResolvedValueOnce({
        Id: 100,
        DeviceCode: "DEV-100",
        DeviceName: "Legacy Device",
        SerialNumberNormalized: "SN-100",
        Status: "Đang hoạt động",
      });

      await expect(gateway.validateAndSnapshot({
        ...input,
        deviceId: 100,
      })).resolves.toMatchObject({
        deviceId: 100,
        deviceCode: "DEV-100",
      });
    });
  });
});
