import {
  type ITicket,
  type ITicketEvent,
  type ITicketEventRepository,
  type ITicketRepository,
  TicketWorkflowService,
} from "@features/tickets";
import type { ISupportAccess } from "@features/supportAccess";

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

describe("TicketWorkflowService", () => {
  it("requires severity, support project, and policy before triage", async () => {
    const tickets = new FakeTicketRepository();
    const events = new FakeTicketEventRepository();
    const service = new TicketWorkflowService(tickets, events);

    await expect(
      service.triage({
        ticketId: 5,
        actor: dispatcherAccess,
        severity: "Major",
        supportProjectId: 12,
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
      severity: "Major",
      supportProjectId: 12,
      slaPolicyId: 3,
    });

    expect(ticket.status).toBe("Triaged");
    expect(ticket.slaPolicyId).toBe(3);
    expect(events.events).toHaveLength(1);
    expect(events.events[0]).toMatchObject({ type: "Triaged", ticketId: 5 });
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
