import type { ISupportAccess } from "@features/supportAccess";
import type { ITicket, ITicketEvent, ITicketEventRepository, ITicketRepository } from "@features/tickets";
import EscalationService, {
  type IEscalationRepository,
} from "@features/tickets/services/EscalationService";
import TicketNotificationService, {
  type ITicketNotificationTransport,
} from "@features/tickets/services/TicketNotificationService";

const regionalLead: ISupportAccess = {
  email: "lead@ctin.vn",
  displayName: "Regional lead",
  isActive: true,
  roles: ["RegionalLead"],
  permittedRegions: ["North"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const ticket: ITicket = {
  id: 7,
  ticketNumber: "TSS-000007",
  source: "Portal",
  status: "InProgress",
  region: "North",
  summary: "Network unavailable",
  requesterEmail: "requester@example.test",
};

class FakeTickets implements ITicketRepository {
  public async getById(): Promise<ITicket | undefined> {
    return ticket;
  }

  public async update(): Promise<ITicket> {
    return ticket;
  }
}

class FakeEvents implements ITicketEventRepository {
  public readonly items: ITicketEvent[] = [];

  public async append(event: ITicketEvent): Promise<void> {
    this.items.push(event);
  }
}

class FakeEscalations implements IEscalationRepository {
  public constructor(private readonly activeLevels: readonly string[] = []) {}

  public async getActiveLevels(): Promise<readonly string[]> {
    return this.activeLevels;
  }

  public async create(escalation: Parameters<IEscalationRepository["create"]>[0]) {
    return escalation;
  }
}

class FakeNotificationTransport implements ITicketNotificationTransport {
  public readonly payloads: Array<{ receiver: { email: string } }> = [];

  public async sendEmail(payload: { receiver: { email: string } }): Promise<boolean> {
    this.payloads.push(payload);
    return true;
  }
}

describe("EscalationService", () => {
  it("advances an un-escalated ticket to L2", async () => {
    const events = new FakeEvents();
    const service = new EscalationService(
      new FakeTickets(),
      events,
      new FakeEscalations(),
    );

    const result = await service.escalate({
      ticketId: ticket.id,
      actor: regionalLead,
      reason: "SLA risk",
      routes: [
        { level: "L2", recipient: { email: "l2@ctin.vn", displayName: "L2 engineer" } },
        { level: "L3", recipient: { email: "l3@ctin.vn", displayName: "L3 engineer" } },
        { level: "Leadership", recipient: { email: "ops@ctin.vn", displayName: "Operations" } },
      ],
    });

    expect(result.level).toBe("L2");
    expect(events.items).toMatchObject([{ type: "Escalated", ticketId: ticket.id }]);
  });

  it("advances through L2, L3, then leadership without skipping an active escalation", async () => {
    const service = new EscalationService(
      new FakeTickets(),
      new FakeEvents(),
      new FakeEscalations(["L2", "L3"]),
    );

    const result = await service.escalate({
      ticketId: ticket.id,
      actor: regionalLead,
      reason: "SLA breached",
      routes: [
        { level: "L2", recipient: { email: "l2@ctin.vn", displayName: "L2 engineer" } },
        { level: "L3", recipient: { email: "l3@ctin.vn", displayName: "L3 engineer" } },
        { level: "Leadership", recipient: { email: "ops@ctin.vn", displayName: "Operations" } },
      ],
    });

    expect(result.level).toBe("Leadership");
  });

  it("suppresses a duplicate notification intent", async () => {
    const transport = new FakeNotificationTransport();
    const service = new TicketNotificationService(transport);
    const intent = {
      id: "ticket-7-escalation-l2",
      recipient: { email: "l2@ctin.vn", displayName: "L2 engineer" },
      subject: "Escalation",
      content: "Ticket needs attention",
    };

    const result = await service.dispatch([intent, intent]);

    expect(result).toEqual({ sent: 1, suppressed: 1, failed: 0 });
    expect(transport.payloads).toHaveLength(1);
  });
});
