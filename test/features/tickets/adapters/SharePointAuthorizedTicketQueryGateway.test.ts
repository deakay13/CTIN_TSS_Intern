import { SharePointAuthorizedTicketQueryGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointAuthorizedTicketQueryGateway";
import { SharePointTicketAccessGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketAccessGateway";
import type { ITicketActor } from "@features/tickets/contracts/ITicketContracts";
import type { ITicketRuntimeAccess } from "@features/tickets/contracts/TicketAuthorization";
import type { EffectiveDataScopeExpression } from "@features/supportAccess/domain/models";
import { TICKET_FIELDS } from "@features/tickets/config/ticketSharePointSchema";

const actor: ITicketActor = {
  userId: "engineer@ctin.vn",
  email: "engineer@ctin.vn",
  roles: [],
};

const scope = (regions: readonly string[]): EffectiveDataScopeExpression => ({
  isSystemAdmin: false,
  all: false,
  keyedScopes: { Region: [...regions] },
  dynamicScopes: [],
  sources: [],
  issues: [],
});

const participatingScope = (): EffectiveDataScopeExpression => ({
  isSystemAdmin: false,
  all: false,
  keyedScopes: {},
  dynamicScopes: ["Participating"],
  sources: [],
  issues: [],
});

const context = {
  pageContext: {
    web: { absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat" },
  },
  spHttpClient: {},
} as any;

const runtimeAccess = (effectiveScope: EffectiveDataScopeExpression): ITicketRuntimeAccess => ({
  snapshot: {
    principalEmail: actor.email,
    resolvedAt: Date.now(),
    decisions: {
      "ticket.read": {
        action: "ticket.read",
        allowed: true,
        decision: "granted",
        effectiveScope,
        sources: [],
        issues: [],
      },
    },
  },
} as unknown as ITicketRuntimeAccess);

describe("SharePointAuthorizedTicketQueryGateway", () => {
  it("hydrates active assignment participants on the readable Ticket detail", async () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any) as any;
    jest.spyOn(gateway, "getItems").mockResolvedValue({
      items: [{
        Id: 101,
        TicketCode: "TKT-00101",
        Subject: "Mất kết nối mạng",
        Status: "Assigned",
        Channel: "Portal",
        CustomerId: { Id: 11, CustomerCode: "CTIN" },
        CustomerIdId: 11,
        ProjectId: { Id: 21, ProjectCode: "PRJ-NET" },
        ProjectIdId: 21,
        Created: "2026-08-10T01:00:00.000Z",
      }],
    });
    jest.spyOn(gateway.participants, "list").mockResolvedValue([
      { id: 1, login: "agent@ctin.vn", role: "Assignee", isActive: true },
      { id: 2, login: "support@ctin.vn", role: "Collaborator", isActive: true },
    ]);

    const result = await gateway.getReadableById(actor, 101);

    expect(result?.primaryAssigneeId).toBe("agent@ctin.vn");
    expect(result?.participants).toEqual([
      { id: 1, email: "agent@ctin.vn", role: "Assignee", isActive: true },
      { id: 2, email: "support@ctin.vn", role: "Collaborator", isActive: true },
    ]);
  });

  it("fails fast when the canonical scope contract is not migrated", async () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any) as any;
    const schemaError = new Error("The field or property 'ScopeResolutionState' does not exist.");
    const getItems = jest.spyOn(gateway, "getItems").mockRejectedValueOnce(schemaError);

    await expect(gateway.getReadableById(actor, 102)).rejects.toBe(schemaError);
    expect(getItems).toHaveBeenCalledTimes(1);
    expect((getItems.mock.calls[0][1] as any).select).toEqual(expect.arrayContaining([TICKET_FIELDS.scopeResolutionState]));
    expect((getItems.mock.calls[0][1] as any).select).not.toEqual(expect.arrayContaining(["ScopeStatus"]));
  });

  it("keeps the canonical scope state in the queue projection", () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any) as any;

    expect(gateway.queueSelect()).toEqual(expect.arrayContaining([TICKET_FIELDS.scopeResolutionState]));
    expect(gateway.queueSelect()).not.toEqual(expect.arrayContaining(["ScopeStatus"]));
  });

  it("keeps the queue projection compact by not selecting duplicate expanded lookup ids", () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any) as any;

    expect(gateway.queueSelect()).toEqual(expect.arrayContaining([
      TICKET_FIELDS.customerLookupId,
      TICKET_FIELDS.projectLookupId,
      TICKET_FIELDS.assignedTeamLookupId,
      TICKET_FIELDS.severityLookupId,
    ]));
    expect(gateway.queueSelect()).not.toEqual(expect.arrayContaining([
      `${TICKET_FIELDS.customerLookup}/Id`,
      `${TICKET_FIELDS.projectLookup}/Id`,
      `${TICKET_FIELDS.assignedTeamLookup}/Id`,
      `${TICKET_FIELDS.severityLookup}/Id`,
      `${TICKET_FIELDS.primaryAssignee}/Id`,
    ]));
  });

  it("loads tickets for Region All without resolving a literal All customer region", async () => {
    const effectiveScope = scope([" All "]);
    const access = {
      getRuntimeAccess: jest.fn().mockResolvedValue({
        snapshot: {
          decisions: {
            "ticket.read": {
              allowed: true,
              issues: [],
              effectiveScope,
            },
          },
        },
      }),
    };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any);
    const getItems = jest.spyOn(gateway, "getItems").mockResolvedValue({
      items: [{
        Id: 101,
        TicketCode: "TKT-00101",
        Subject: "Mất kết nối mạng",
        Status: "New",
        Channel: "Portal",
        CustomerId: { Id: 11, CustomerCode: "CTIN" },
        CustomerIdId: 11,
        ProjectId: { Id: 21, ProjectCode: "PRJ-NET" },
        ProjectIdId: 21,
        Created: "2026-08-10T01:00:00.000Z",
      }],
    } as any);

    const result = await gateway.listReadablePage(actor, { page: 1, pageSize: 100 });

    expect(result.items).toHaveLength(1);
    expect(result.items[0].ticketCode).toBe("TKT-00101");
    expect(getItems).toHaveBeenCalledTimes(1);
    expect(getItems).toHaveBeenCalledWith(
      "TSS_Tickets",
      expect.objectContaining({ filter: "CustomerIdId gt 0" }),
    );
    const query = getItems.mock.calls[0][1];
    expect(query.select).not.toEqual(expect.arrayContaining([
      TICKET_FIELDS.description,
      TICKET_FIELDS.rootCause,
      TICKET_FIELDS.workaround,
      TICKET_FIELDS.resolution,
    ]));
  });

  it("always logs the ticket.read decision and applied data-scope filter as JSON", async () => {
    const effectiveScope = scope(["North"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, decision: "granted", issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any);
    jest.spyOn(gateway as any, "resolveRegionCustomerIds").mockResolvedValue([11]);
    jest.spyOn(gateway as any, "resolveIds").mockResolvedValue([]);
    jest.spyOn((gateway as any).teamVisibility, "listActiveTeamIdsForUser").mockResolvedValue([]);
    jest.spyOn(gateway, "getItems").mockResolvedValue({ items: [], nextLink: undefined } as any);
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);

    try {
      await gateway.listReadablePage(actor, { pageSize: 10 });

      const entries = log.mock.calls
        .filter(([label]) => label === "[TKT_DATA_SCOPE_CHECK]")
        .map(([, payload]) => JSON.parse(String(payload)));
      expect(entries).toEqual(expect.arrayContaining([
        expect.objectContaining({
          stage: "authorization-decision",
          actorEmail: actor.email,
          action: "ticket.read",
          allowed: true,
          effectiveScope,
        }),
        expect.objectContaining({
          stage: "queue-result",
          actorEmail: actor.email,
          effectiveScope,
          sharePointItemCount: 0,
          renderedItemCount: 0,
        }),
      ]));
      expect(entries.find((entry) => entry.stage === "queue-result")?.authorizationFilter).toContain("CustomerIdId eq 11");
    } finally {
      log.mockRestore();
    }
  });

  it("resolves a concrete Region scope without including nationwide customers", async () => {
    const effectiveScope = scope(["North"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any) as any;
    jest.spyOn(gateway, "getAllItems").mockResolvedValue([
      { Id: 1, Region: "Toàn quốc" },
      { Id: 2, Region: "Miền Bắc" },
      { Id: 3, Region: "Miền Trung" },
    ]);

    await expect(gateway.resolveRegionCustomerIds(["North"])).resolves.toEqual([2]);
  });

  it("passes SharePoint nextLink through and rejects a repeated continuation", async () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any);
    const row = {
      Id: 201, TicketCode: "TKT-00201", Subject: "Cursor test", Status: "New", Channel: "Portal",
      CustomerId: { Id: 11, CustomerCode: "CTIN" }, CustomerIdId: 11,
      ProjectId: { Id: 21, ProjectCode: "PRJ" }, ProjectIdId: 21, Created: "2026-08-10T01:00:00.000Z",
    };
    const getItems = jest.spyOn(gateway, "getItems").mockResolvedValue({ items: [row], nextLink: "next-1" } as any);
    const getByUrl = jest.spyOn(gateway, "getItemsByUrl").mockResolvedValue({ items: [{ ...row, Id: 200, TicketCode: "TKT-00200" }], nextLink: undefined } as any);

    const first = await gateway.listReadablePage(actor, { pageSize: 1 });
    const second = await gateway.listReadablePage(actor, { pageSize: 1, continuationToken: first.continuationToken });
    expect(first.continuationToken).toBe("next-1");
    expect(getItems.mock.calls[0][1]).toEqual(expect.objectContaining({ top: 1 }));
    expect(second.items[0].id).toBe(200);
    expect(getByUrl).toHaveBeenCalledWith("next-1");

    getByUrl.mockResolvedValueOnce({ items: [row], nextLink: "repeat" } as any);
    await expect(gateway.listReadablePage(actor, { pageSize: 1, continuationToken: "repeat" }))
      .rejects.toThrow("TKT_QUERY_CONTINUATION_REPEATED");
  });

  it("filters Toàn quốc in memory without invalid lookup projections or a 50-project limit", async () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any) as any;
    const projects = Array.from({ length: 75 }, (_, index) => ({
      Id: index + 1,
      Region: index === 74 ? "Toàn quốc" : index === 73 ? "" : "Miền Bắc",
    }));
    jest.spyOn(gateway, "getAllItems").mockImplementation(async (listTitle: string) => {
      if (listTitle === "TSS_Projects") return projects;
      if (listTitle === "TSS_Customers") return [{ Id: 11, Region: "Toàn quốc" }, { Id: 12, Region: "Miền Bắc" }];
      return [];
    });
    const ticketRow = (id: number, projectId: number, customerId: number) => ({
      Id: id, TicketCode: `TKT-${id}`, Subject: `Ticket ${id}`, Status: "New", Channel: "Portal",
      CustomerId: { Id: customerId, CustomerCode: `CUS-${customerId}` }, CustomerIdId: customerId,
      ProjectId: { Id: projectId, ProjectCode: `PRJ-${projectId}` }, ProjectIdId: projectId,
      Created: "2026-08-10T01:00:00.000Z",
    });
    const getItems = jest.spyOn(gateway, "getItems").mockResolvedValue({
      items: [ticketRow(1, 75, 12), ticketRow(2, 1, 11), ticketRow(3, 74, 11)],
      nextLink: undefined,
    } as any);

    const result = await gateway.listReadablePage(actor, { region: "Toàn quốc", pageSize: 10 });
    expect(result.items.map((item: any) => item.id)).toEqual([1, 3]);
    const ticketQuery = getItems.mock.calls.find(([listTitle]: [string]) => listTitle === "TSS_Tickets")?.[1] as any;
    expect(ticketQuery.select).not.toEqual(expect.arrayContaining(["ProjectId/Region", "CustomerId/Region"]));
    expect(ticketQuery.filter).toBe("CustomerIdId gt 0");
  });

  it("returns exact cached counts from all readable pages and authoritative SLA rows", async () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any);
    const getItems = jest.spyOn(gateway, "getItems").mockResolvedValue({
      items: [
        { Id: 1, Status: "New", RequesterEmail: actor.email },
        { Id: 2, Status: "PendingApproval", PrimaryAssignee: { EMail: actor.email } },
        { Id: 3, Status: "Closed" },
      ],
      nextLink: undefined,
    } as any);
    const getAllItems = jest.spyOn(gateway, "getAllItems").mockResolvedValue([
      { TicketId: { Id: 1 }, SlaStatus: "At Risk" },
      { TicketId: { Id: 2 }, SlaStatus: "Breached" },
    ] as any);

    const first = await gateway.getReadableQueueCounts(actor);
    const second = await gateway.getReadableQueueCounts(actor);
    expect(first).toEqual(expect.objectContaining({ all: 3, teamQueue: 2, myTickets: 2, slaRisk: 2, waiting: 0, resolved: 0, cancelled: 0, closed: 1, atRisk: 1, breached: 1 }));
    expect(second).toEqual(first);
    expect(getItems).toHaveBeenCalledTimes(1);
    expect(getAllItems).toHaveBeenCalledTimes(1);
  });

  it("bypasses the queue-count cache when forceRefresh is requested", async () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any);
    const getItems = jest.spyOn(gateway, "getItems").mockResolvedValue({ items: [], nextLink: undefined } as any);

    await gateway.getReadableQueueCounts(actor);
    await gateway.getReadableQueueCounts(actor, {}, true);

    expect(getItems).toHaveBeenCalledTimes(2);
  });

  it("excludes participant access while the assignment activity is Pending", async () => {
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, {} as any) as any;
    jest.spyOn(gateway, "resolveIds").mockResolvedValue([]);
    jest.spyOn(gateway.participants, "listTicketIdsForActiveParticipant").mockResolvedValue([101, 102]);
    jest.spyOn(gateway.teamVisibility, "listActiveTeamIdsForUser").mockResolvedValue([]);
    jest.spyOn(gateway.pendingAssignmentResolver, "ticketIds").mockResolvedValue(new Set([102]));

    await expect(gateway.authorizationFilter(participatingScope(), actor.email)).resolves.toBe("Id eq 101");
    expect(gateway.pendingAssignmentResolver.ticketIds).toHaveBeenCalledWith([101, 102]);
  });

  it("loads Breached before At Risk from the SLA list and applies TKT authorization", async () => {
    const effectiveScope = scope(["All"]);
    const access = { getRuntimeAccess: jest.fn().mockResolvedValue({ snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } } }) };
    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any);
    const ticketRow = (id: number) => ({
      Id: id, TicketCode: `TKT-${id}`, Subject: `Ticket ${id}`, Status: "New", Channel: "Portal",
      CustomerId: { Id: 11, CustomerCode: "CTIN" }, CustomerIdId: 11,
      ProjectId: { Id: 21, ProjectCode: "PRJ" }, ProjectIdId: 21, Created: "2026-08-10T01:00:00.000Z",
    });
    jest.spyOn(gateway, "getItems").mockImplementation(async (listTitle: string, query: any) => {
      if (listTitle === "TSS_Tickets") {
        const id = String(query.filter).includes("Id eq 2") ? 2 : 1;
        return { items: [ticketRow(id)], nextLink: undefined } as any;
      }
      if (String(query.filter).includes("Breached")) return { items: [{ TicketId: { Id: 1 } }], nextLink: undefined } as any;
      return { items: [{ TicketId: { Id: 2 } }], nextLink: undefined } as any;
    });

    const result = await gateway.listReadablePage(actor, { pageSize: 2, slaState: "Risk" });
    expect(result.items.map((item) => item.id)).toEqual([1, 2]);
    expect(result.hasNextPage).toBe(false);
  });

  it("enriches queue tickets and ticket detail with accented assignee names from resolver", async () => {
    const effectiveScope = scope(["All"]);
    const access = {
      getRuntimeAccess: jest.fn().mockResolvedValue({
        snapshot: { decisions: { "ticket.read": { allowed: true, issues: [], effectiveScope } } },
      }),
    };
    const mockResolver = {
      enrichTickets: jest.fn().mockImplementation((tickets) =>
        Promise.resolve(tickets.map((t: any) => ({ ...t, primaryAssigneeName: "Nguyễn Tiến Đạt" })))),
      enrichTicket: jest.fn().mockImplementation((ticket) =>
        Promise.resolve({ ...ticket, primaryAssigneeName: "Nguyễn Tiến Đạt" })),
    } as any;

    const gateway = new SharePointAuthorizedTicketQueryGateway(context, access as any, mockResolver) as any;
    jest.spyOn(gateway, "getItems").mockResolvedValue({
      items: [{
        Id: 101,
        TicketCode: "TKT-00101",
        Subject: "Mất kết nối",
        Status: "Assigned",
        Channel: "Portal",
        PrimaryAssignee: { Id: 12, Title: "Nguyen Tien Dat", EMail: "datnt@ctin.vn" },
        Created: "2026-08-10T01:00:00.000Z",
      }],
    });
    jest.spyOn(gateway.participants, "list").mockResolvedValue([]);

    const page = await gateway.listReadablePage(actor, { pageSize: 10 });
    expect(mockResolver.enrichTickets).toHaveBeenCalledTimes(1);
    expect(page.items[0].primaryAssigneeName).toBe("Nguyễn Tiến Đạt");

    const detail = await gateway.getReadableById(actor, 101);
    expect(mockResolver.enrichTicket).toHaveBeenCalledTimes(1);
    expect(detail?.primaryAssigneeName).toBe("Nguyễn Tiến Đạt");
  });
});

describe("SharePointTicketAccessGateway", () => {
  it("allows a Ticket resource from any region for Region All", async () => {
    const gateway = new SharePointTicketAccessGateway(context);
    jest.spyOn(gateway, "getRuntimeAccess").mockResolvedValue(runtimeAccess(scope(["All"])));

    await expect(gateway.canPerform(
      actor,
      { id: 101, regionKey: "North", customerKey: "CTIN" },
      "ticket.read",
    )).resolves.toBe(true);
  });

  it("keeps a concrete region scope restricted", async () => {
    const gateway = new SharePointTicketAccessGateway(context);
    jest.spyOn(gateway, "getRuntimeAccess").mockResolvedValue(runtimeAccess(scope(["North"])));

    await expect(gateway.canPerform(
      actor,
      { id: 101, regionKey: "South", customerKey: "CTIN" },
      "ticket.read",
    )).resolves.toBe(false);
  });

  it("fails closed for Region All when the resource has no region binding", async () => {
    const gateway = new SharePointTicketAccessGateway(context);
    jest.spyOn(gateway, "getRuntimeAccess").mockResolvedValue(runtimeAccess(scope(["All"])));

    await expect(gateway.canPerform(
      actor,
      { id: 102 },
      "ticket.read",
    )).resolves.toBe(false);
  });
});
