import {
  TicketCreateAdapter,
  TicketQueueAdapter,
  TicketDetailAdapter,
  TicketCatalogAdapter,
  getWorkflowCapabilities,
  type ITicketUiRuntime,
} from "@features/tickets/adapters/TicketUiAdapters";
import type {
  ITicketReadModel,
  ICreateTicketCommand,
  ITicketCommandResult,
  ITicketQueryInput,
} from "@features/tickets/contracts/ITicketContracts";
import type {
  ITicketCustomerOption,
  ITicketSupportProjectOption,
  ITicketDeviceOption,
} from "@features/tickets/components/TicketForm/TicketForm";
import { SharePointTicketStore, TicketQueryService } from "@features/tickets";
import * as httpHelper from "@core/helper/httpHelper";

const mockActor = {
  userId: "agent-001",
  email: "agent@ctin.vn",
  roles: ["Agent"],
};

const mockReadModel: ITicketReadModel = {
  id: 200,
  ticketCode: "TKT-2026-00200",
  subject: "Core Network Outage",
  description: "BGP Session dropped",
  source: "Portal",
  status: "New",
  requesterEmail: "admin@customer.com",
  requesterName: "Customer Admin",
  customerId: 100,
  projectId: 200,
  deviceId: 300,
  severityId: 1,
  priority: "P1",
  ticketType: "Incident",
  createdAt: new Date("2026-08-04T11:00:00Z"),
};

describe("TicketRuntimeIntegration Suite", () => {
  describe("1. Create Route Adapter Integration", () => {
    it("submits createTicket form values directly to commandService.create", async () => {
      let executedCommand: ICreateTicketCommand | undefined;

      const mockCommandService = {
        create: jest.fn().mockImplementation((cmd: ICreateTicketCommand) => {
          executedCommand = cmd;
          return Promise.resolve<ITicketCommandResult<ITicketReadModel>>({
            ok: true,
            value: mockReadModel,
          });
        }),
      } as any;

      const runtime: ITicketUiRuntime = {
        commandService: mockCommandService,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const adapter = new TicketCreateAdapter(runtime);
      const createdTicket = await adapter.createTicket({
        summary: "Core Network Outage",
        description: "BGP Session dropped",
        source: "Portal",
        requesterEmail: "admin@customer.com",
        requesterName: "Customer Admin",
        customerId: 100,
        supportProjectId: 200,
        deviceId: 300,
        serial: "SN-CORE-01",
        severityId: 1,
        priority: "P1",
        ticketType: "Incident",
      });

      expect(mockCommandService.create).toHaveBeenCalledTimes(1);
      expect(executedCommand?.subject).toBe("Core Network Outage");
      expect(executedCommand?.customerId).toBe(100);
      expect(executedCommand?.projectId).toBe(200);
      expect(executedCommand?.deviceId).toBe(300);
      expect(createdTicket.id).toBe(200);
      expect(createdTicket.ticketNumber).toBe("TKT-2026-00200");
    });
  });

  describe("2. Queue Page Adapter Integration", () => {
    it("delegates team queue requests to queryService.getTeamQueue with queryInput", async () => {
      let passedInput: ITicketQueryInput | undefined;

      const mockQueryService = {
        getTeamQueue: jest.fn().mockImplementation((_actor, _teamId, input) => {
          passedInput = input;
          return Promise.resolve({
            items: [mockReadModel],
            page: 1,
            pageSize: 20,
            hasNextPage: false,
          });
        }),
      } as any;

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: mockQueryService,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const adapter = new TicketQueueAdapter(runtime);
      const page = await adapter.loadQueue(undefined, "active", {
        search: "Outage",
        status: "New",
        pageNumber: 1,
        pageSize: 20,
      });

      expect(mockQueryService.getTeamQueue).toHaveBeenCalledWith(mockActor, undefined, expect.any(Object));
      expect(passedInput?.search).toBe("Outage");
      expect(passedInput?.status).toBe("New");
      expect(page.items).toHaveLength(1);
      expect(page.items[0].ticketNumber).toBe("TKT-2026-00200");
      expect(page.items[0].status).toBe("New");
    });

    it.each([
      ["in_progress", ["New", "Triage", "Assigned", "InProgress"]],
      ["resolved", "Resolved"],
      ["waiting", ["Waiting", "PendingApproval"]],
      ["cancelled", "Cancelled"],
      ["closed", "Closed"],
    ])("maps the %s category to its status filter", async (queueKind, expectedStatus) => {
      let passedInput: ITicketQueryInput | undefined;
      const mockQueryService = {
        getTeamQueue: jest.fn().mockImplementation((_actor, _teamId, input) => {
          passedInput = input;
          return Promise.resolve({ items: [], page: 1, pageSize: 10, hasNextPage: false });
        }),
      } as any;
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: mockQueryService,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      await new TicketQueueAdapter(runtime).loadQueue(undefined, queueKind as any);

      expect(passedInput?.status).toEqual(expectedStatus);
    });

    it("delegates team queue requests to queryService.getTeamQueue with teamId", async () => {
      let passedTeamId: number | undefined;

      const mockQueryService = {
        getTeamQueue: jest.fn().mockImplementation((_actor, teamId, _input) => {
          passedTeamId = teamId;
          return Promise.resolve({
            items: [mockReadModel],
            page: 1,
            pageSize: 20,
            hasNextPage: false,
          });
        }),
      } as any;

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: mockQueryService,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const adapter = new TicketQueueAdapter(runtime);
      await adapter.loadQueue(undefined, "all", { teamId: 77 });

      expect(passedTeamId).toBe(77);
    });
  });

  describe("3. Detail Page Adapter Integration", () => {
    it("fetches ticket details and activity events from queryService and activityQuery", async () => {
      const mockQueryService = {
        getDetail: jest.fn().mockResolvedValue(mockReadModel),
      } as any;

      const mockActivityQuery = {
        list: jest.fn().mockResolvedValue([
          {
            id: 1,
            type: "Created",
            actorId: "admin@customer.com",
            occurredAt: new Date("2026-08-04T11:00:00Z"),
            content: "Ticket created via Portal",
          },
        ]),
      };

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: mockQueryService,
        catalogGateway: {} as any,
        actor: mockActor,
        activityQuery: mockActivityQuery,
      };

      const adapter = new TicketDetailAdapter(runtime);
      const ticket = await adapter.loadTicket(200);
      const events = await adapter.loadEvents(200);

      expect(ticket?.id).toBe(200);
      expect(events).toHaveLength(1);
      expect(events[0].actor.email).toBe("admin@customer.com");
      expect(events[0].actor.displayName).toBe("admin@customer.com");
      expect(events[0].changes.content).toBe("Ticket created via Portal");
    });
  });

  describe("4. Catalog Cascade Integration (Customer -> Project -> Device)", () => {
    it("cascades catalog data appropriately through TicketCatalogAdapter", async () => {
      const mockCatalogGateway = {
        getCustomers: jest.fn().mockResolvedValue([
          { id: 10, code: "CUST-A", name: "Customer A", isActive: true },
        ]),
        getProjects: jest.fn().mockResolvedValue([
          { id: 100, customerId: 10, code: "PROJ-A1", name: "Project A1", isActive: true },
        ]),
        getDevices: jest.fn().mockResolvedValue([
          { id: 1000, projectId: 100, code: "DEV-1", serialNumber: "SN-999", isActive: true },
        ]),
        resolveDeviceBySerial: jest.fn().mockResolvedValue({
          id: 1000,
          projectId: 100,
          customerId: 10,
          code: "DEV-1",
          serialNumber: "SN-999",
        }),
        getSeverities: jest.fn().mockResolvedValue([{ id: 1, code: "S1", level: "Critical", isActive: true }]),
        getPriorities: jest.fn().mockResolvedValue([{ code: "P1", name: "P1 - Urgent", sortOrder: 1, isActive: true }]),
        getTicketTypes: jest.fn().mockResolvedValue([{ code: "Incident", name: "Sự cố", sortOrder: 1, isActive: true }]),
      };

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: mockCatalogGateway as any,
        actor: mockActor,
      };

      const adapter = new TicketCatalogAdapter(runtime);

      // Step 1: Load Customers
      const customers = await adapter.loadCustomers();
      expect(customers).toHaveLength(1);
      expect(customers[0].id).toBe(10);

      // Step 2: Cascade Load Projects for Customer 10
      const projects = await adapter.loadProjects(customers[0].id);
      expect(projects).toHaveLength(1);
      expect(projects[0].id).toBe(100);

      // Step 3: Cascade Load Devices for Project 100
      const devices = await adapter.loadDevices(projects[0].id);
      expect(devices).toHaveLength(1);
      expect(devices[0].id).toBe(1000);

      // Step 4: Resolve Serial
      const resolved = await adapter.resolveSerial("SN-999");
      expect(resolved?.device.id).toBe(1000);
    });
  });

  describe("5. Capability Unavailable Security Integration", () => {
    it("defaults to fail-closed all false when capability gateway is absent", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const caps = await getWorkflowCapabilities(runtime, mockReadModel);
      expect(caps.canAssign).toBe(false);
      expect(caps.canWork).toBe(false);
      expect(caps.canResolve).toBe(false);
      expect(caps.canClose).toBe(false);
      expect(caps.canCancel).toBe(false);
    });
  });

  describe("6. Production Runtime Guard Test", () => {
    it("SharePointTicketStore fails cleanly when ETag is missing for update", async () => {
      const store = new SharePointTicketStore(null as any);
      await expect(store.update(1, {}, undefined)).rejects.toThrow(
        "ConcurrencyConflict: expected SharePoint ETag is required for Ticket updates.",
      );
    });
  });

  describe("7. Real SharePoint Production Runtime Path Integration", () => {
    it("builds a SharePoint-compatible substring search filter", async () => {
      const mockContext: any = {
        spHttpClient: {},
        pageContext: {
          web: {
            absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
          },
        },
      };

      const spStore = new SharePointTicketStore(mockContext);
      const getAllItemsSpy = jest.spyOn(spStore, "getAllItems").mockResolvedValue([]);

      await spStore.list({ search: "a", page: 1, pageSize: 25 });

      const options = getAllItemsSpy.mock.calls[0]?.[1] as { filter?: string };
      expect(options.filter).toBe(
        "(substringof('a',TicketCode) or substringof('a',Subject) or " +
        "substringof('a',RequesterEmail) or substringof('a',CustomerCode) or " +
        "substringof('a',ProjectCode) or substringof('a',DeviceCode) or " +
        "substringof('a',SerialNumber))",
      );
      expect(options.filter).not.toContain("eq true");
    });

    it("routes UI Adapters directly to SharePointTicketStore without using mock adapters", async () => {
      const mockContext: any = {
        spHttpClient: {},
        pageContext: {
          web: {
            absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
          },
        },
      };

      const spStore = new SharePointTicketStore(mockContext);
      const getItemByIdSpy = jest.spyOn(spStore, "getItemById").mockResolvedValue({
        Id: 500,
        Subject: "SP Ticket 500",
        TicketCode: "TKT-2026-00500",
        Description: "SharePoint test description",
        Channel: "Portal",
        Status: "New",
        ApprovalStatus: "NotRequired",
        RequesterEmail: "sp@customer.com",
        CustomerId: { Id: 10, Title: "Customer 10" },
        ProjectId: { Id: 20, Title: "Project 20" },
        SeverityId: { Id: 1, Title: "S1" },
        Priority: "P1",
        TicketType: "Incident",
        Created: "2026-08-04T10:00:00Z",
      });

      const storeGetByIdSpy = jest.spyOn(spStore, "getById");

      const queryService = new TicketQueryService(spStore);

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const detailAdapter = new TicketDetailAdapter(runtime);
      const ticket = await detailAdapter.loadTicket(500);

      expect(getItemByIdSpy).toHaveBeenCalled();
      expect(storeGetByIdSpy).toHaveBeenCalledWith(500);
      expect(ticket?.id).toBe(500);
      expect(ticket?.ticketNumber).toBe("TKT-2026-00500");
      expect(ticket?.summary).toBe("SP Ticket 500");
    });

    it("creates TSS_Tickets without POST retry and reconciles an ambiguous response by TicketCode", async () => {
      const mockContext: any = {
        spHttpClient: {},
        pageContext: {
          web: {
            absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
          },
        },
      };
      const store = new SharePointTicketStore(mockContext);
      jest.spyOn(store, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_TicketsListItem");
      const getByIdSpy = jest.spyOn(store, "getById").mockResolvedValue({ ...mockReadModel, id: 501 });
      const getItemsSpy = jest.spyOn(store, "getItems").mockResolvedValue({ items: [{ Id: 501 }], nextLink: undefined });
      const fetchSpy = jest.spyOn(httpHelper, "fetchWithRetryAndTimeout")
        .mockRejectedValueOnce(new Error("Timeout after SharePoint accepted the request."));

      const created = await store.create({ ...mockReadModel, ticketCode: "TKT-2026-00999" });

      expect(created.id).toBe(501);
      expect(getByIdSpy).toHaveBeenCalledWith(501);
      expect(getItemsSpy).toHaveBeenCalledWith("TSS_Tickets", expect.objectContaining({ filter: "TicketCode eq 'TKT-2026-00999'" }));
      expect(fetchSpy.mock.calls[0]?.[4]).toEqual({ maxRetries: 0 });
    });

    it("does not silently downgrade a scope update when the canonical field is missing", async () => {
      const mockContext: any = {
        spHttpClient: {},
        pageContext: {
          web: {
            absoluteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
          },
        },
      };
      const store = new SharePointTicketStore(mockContext);
      jest.spyOn(store, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_TicketsListItem");
      jest.spyOn(store, "getById").mockResolvedValue({ ...mockReadModel, id: 502 });
      const fetchSpy = jest.spyOn(httpHelper, "fetchWithRetryAndTimeout").mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => '{"error":{"message":"The field or property \'ScopeResolutionState\' does not exist."}}',
      } as any);
      fetchSpy.mockClear();

      await expect(store.update(502, {
        scopeStatus: "OutOfScope",
        scopeResolutionState: "OutOfScope",
      }, '"1"')).rejects.toThrow("ScopeResolutionState");

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const firstPayload = JSON.parse(fetchSpy.mock.calls[0][3]?.body as string);
      expect(firstPayload.ScopeResolutionState).toBe("OutOfScope");
      expect(firstPayload).not.toHaveProperty("ScopeStatus");
    });
  });

  describe("8. Pure Production SharePoint Runtime Wiring Test", () => {
    it("instantiates production SharePoint gateways without relying on mock gateways", () => {
      const mockContext: any = {
        spHttpClient: {},
        pageContext: {
          web: {
            absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
          },
        },
      };

      const spStore = new SharePointTicketStore(mockContext);
      const queryService = new TicketQueryService(spStore);

      expect(spStore).toBeDefined();
      expect(queryService).toBeDefined();
    });
  });
});
