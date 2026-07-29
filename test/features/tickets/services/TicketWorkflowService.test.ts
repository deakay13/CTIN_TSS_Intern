import {
  getAllowedTicketTransitions,
  type ITicket,
  type ITicketEvent,
  type ITicketEventRepository,
  type ITicketRepository,
  TicketWorkflowService,
} from "@features/tickets";
import type { ISupportAccess } from "@features/supportAccess";
import type { ISlaPolicy } from "@features/supportSla";
import TicketSlaProjectionService from "@features/supportSla/services/TicketSlaProjectionService";

const dispatcherAccess: ISupportAccess = {
  email: "dispatcher@ctin.vn",
  displayName: "Dispatcher",
  isActive: true,
  roles: ["Dispatcher"],
  permittedRegions: ["North"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const regionalLeadAccess: ISupportAccess = {
  ...dispatcherAccess,
  roles: ["RegionalLead"],
};

const createTicket = (overrides: Partial<ITicket> = {}): ITicket => ({
  id: 5,
  ticketNumber: "TSS-000005",
  source: "Portal",
  status: "New",
  region: "North",
  summary: "Router is offline",
  requesterEmail: "customer@example.com",
  ...overrides,
});

class FakeTicketRepository implements ITicketRepository {
  public updates: Array<Partial<ITicket>> = [];

  public constructor(private ticket: ITicket = createTicket()) {}

  public async getById(): Promise<ITicket | undefined> {
    return this.ticket;
  }

  public async update(id: number, changes: Partial<ITicket>): Promise<ITicket> {
    this.ticket = { ...this.ticket, id, ...changes };
    this.updates.push(changes);
    return this.ticket;
  }
}

class FakeTicketEventRepository implements ITicketEventRepository {
  public events: ITicketEvent[] = [];

  public async append(event: ITicketEvent): Promise<void> {
    this.events.push(event);
  }
}

const slaPolicy: ISlaPolicy = {
  id: 3,
  code: "SLA-N-HIGH",
  supportProjectId: 12,
  severity: "Major",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  warningPercent: 50,
  riskPercent: 80,
  version: 2,
  isActive: true,
};

describe("TicketWorkflowService", () => {
  it("exposes only valid next statuses for the current ticket state", () => {
    expect(getAllowedTicketTransitions("InProgress")).toEqual([
      "PendingCustomer",
      "PendingVendor",
      "PendingChange",
      "Resolved",
      "Cancelled",
    ]);
    expect(getAllowedTicketTransitions("Closed")).toEqual([]);
  });
  it("requires severity, support project, and policy before triage", async () => {
    const tickets = new FakeTicketRepository();
    const events = new FakeTicketEventRepository();
    const service = new TicketWorkflowService(tickets, events);

    await expect(
      service.triage({
        ticketId: 5,
        actor: dispatcherAccess,
        severityId: 3,
        severity: "Major",
        supportProjectId: 12,
        categoryId: 1,
      }),
    ).rejects.toThrow("SLA policy");
    expect(tickets.updates).toEqual([]);
    expect(events.events).toEqual([]);
  });

  it("transitions a new ticket to triaged and appends an audit event", async () => {
    const tickets = new FakeTicketRepository();
    const events = new FakeTicketEventRepository();
    const service = new TicketWorkflowService(tickets, events);

    const ticket = await service.triage({
      ticketId: 5,
      actor: dispatcherAccess,
      severityId: 3,
      severity: "Major",
      supportProjectId: 12,
      categoryId: 1,
      slaPolicyId: 3,
    });

    expect(ticket.status).toBe("Triaged");
    expect(ticket.severityId).toBe(3);
    expect(ticket.slaPolicyId).toBe(3);
    expect(tickets.updates[0]).toMatchObject({ severityId: 3, severity: "Major" });
    expect(events.events).toHaveLength(1);
    expect(events.events[0]).toMatchObject({ type: "Triaged", ticketId: 5 });
  });

  it("pins SLA during triage and audits clock pause and resume with pending states", async () => {
    const tickets = new FakeTicketRepository();
    const events = new FakeTicketEventRepository();
    const service = new TicketWorkflowService(tickets, events, new TicketSlaProjectionService());
    const scopedLeadAccess: ISupportAccess = {
      ...regionalLeadAccess,
      permittedSupportProjectIds: [12],
    };

    const triaged = await service.triage({
      ticketId: 5,
      actor: dispatcherAccess,
      severityId: 3,
      severity: "Major",
      supportProjectId: 12,
      categoryId: 1,
      slaPolicyId: 3,
      slaPolicy,
      slaCalendar: { kind: "AlwaysOn" },
      occurredAt: new Date("2026-07-22T00:00:00.000Z"),
    });

    const assigned = await service.assign({ ticketId: 5, actor: scopedLeadAccess, assigneeEmail: "l1@ctin.vn" });
    await service.changeStatus({ ticketId: 5, actor: scopedLeadAccess, status: "InProgress" });
    const pending = await service.changeStatus({
      ticketId: 5,
      actor: scopedLeadAccess,
      status: "PendingVendor",
      occurredAt: new Date("2026-07-22T00:10:00.000Z"),
    });
    const resumed = await service.changeStatus({
      ticketId: 5,
      actor: scopedLeadAccess,
      status: "InProgress",
      occurredAt: new Date("2026-07-22T00:40:00.000Z"),
    });

    expect(triaged.sla?.policy).toEqual({
      id: 3,
      code: "SLA-N-HIGH",
      version: 2,
      warningPercent: 50,
      riskPercent: 80,
    });
    expect(assigned.status).toBe("Assigned");
    expect(pending.sla?.pauseReason).toBe("PendingVendor");
    expect(resumed.sla?.clocks.response?.dueAt).toEqual(new Date("2026-07-22T01:00:00.000Z"));
    expect(events.events.filter((event) => event.type === "SlaUpdated")).toHaveLength(2);
  });

  it("rejects an illegal lifecycle transition without changing the ticket", async () => {
    const tickets = new FakeTicketRepository(createTicket({ status: "New" }));
    const events = new FakeTicketEventRepository();
    const service = new TicketWorkflowService(tickets, events);

    await expect(
      service.changeStatus({
        ticketId: 5,
        actor: regionalLeadAccess,
        status: "Closed",
      }),
    ).rejects.toThrow("not allowed");
    expect(tickets.updates).toEqual([]);
  });

  it("denies assignment when the actor has no assignment permission", async () => {
    const tickets = new FakeTicketRepository(createTicket({ status: "Triaged" }));
    const events = new FakeTicketEventRepository();
    const service = new TicketWorkflowService(tickets, events);

    await expect(
      service.assign({
        ticketId: 5,
        actor: dispatcherAccess,
        assigneeEmail: "l1@ctin.vn",
      }),
    ).rejects.toThrow("not permitted");
    expect(tickets.updates).toEqual([]);
  });

  it("denies a ticket outside the actor's permitted support-project scope", async () => {
    const tickets = new FakeTicketRepository(
      createTicket({ status: "Triaged", supportProjectId: 12 }),
    );
    const service = new TicketWorkflowService(tickets, new FakeTicketEventRepository());
    const actor: ISupportAccess = {
      ...regionalLeadAccess,
      permittedSupportProjectIds: [99],
    };

    await expect(
      service.assign({ ticketId: 5, actor, assigneeEmail: "l1@ctin.vn" }),
    ).rejects.toThrow("support project");
    expect(tickets.updates).toEqual([]);
  });

  it("requires resolution evidence and closure evidence", async () => {
    const service = new TicketWorkflowService(
      new FakeTicketRepository(createTicket({ status: "InProgress" })),
      new FakeTicketEventRepository(),
    );

    await expect(
      service.resolve({ ticketId: 5, actor: regionalLeadAccess, resolutionSummary: "" }),
    ).rejects.toThrow("resolution summary");
  });
});
