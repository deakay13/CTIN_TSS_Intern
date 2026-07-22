import type { ISupportAccess } from "@features/supportAccess";
import type { ITicket, ITicketEvent, ITicketEventRepository, ITicketRepository } from "@features/tickets";
import OnCallDispatchService, {
  type IOnCallCoverageRepository,
} from "@features/onCall/services/OnCallDispatchService";
import type { IOnCallRotation } from "@features/onCall/models/IOnCallRotation";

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
  id: 9,
  ticketNumber: "TSS-000009",
  source: "Hotline",
  status: "Triaged",
  region: "North",
  summary: "Core switch failure",
  requesterEmail: "requester@example.test",
};

const rotation: IOnCallRotation = {
  id: 3,
  region: "North",
  startsAt: new Date("2026-07-22T00:00:00.000Z"),
  endsAt: new Date("2026-07-23T00:00:00.000Z"),
  primary: { email: "primary@ctin.vn", displayName: "Primary engineer" },
  backup: { email: "backup@ctin.vn", displayName: "Backup engineer" },
};

class FakeCoverage implements IOnCallCoverageRepository {
  public constructor(private readonly rotations: readonly IOnCallRotation[]) {}

  public async findCoverage(): Promise<readonly IOnCallRotation[]> {
    return this.rotations;
  }
}

class FakeTickets implements ITicketRepository {
  public readonly updates: Array<Partial<ITicket>> = [];

  public async getById(): Promise<ITicket | undefined> {
    return ticket;
  }

  public async update(_id: number, changes: Partial<ITicket>): Promise<ITicket> {
    this.updates.push(changes);
    return { ...ticket, ...changes };
  }
}

class FakeEvents implements ITicketEventRepository {
  public readonly items: ITicketEvent[] = [];

  public async append(event: ITicketEvent): Promise<void> {
    this.items.push(event);
  }
}

describe("OnCallDispatchService", () => {
  it("rejects dispatch when no active coverage exists", async () => {
    const service = new OnCallDispatchService(
      new FakeCoverage([]),
      new FakeTickets(),
      new FakeEvents(),
    );

    await expect(
      service.dispatch({
        ticketId: ticket.id,
        actor: regionalLead,
        occurredAt: new Date("2026-07-22T08:00:00.000Z"),
      }),
    ).rejects.toThrow("No on-call coverage");
  });

  it("selects the primary engineer when available", async () => {
    const tickets = new FakeTickets();
    const events = new FakeEvents();
    const service = new OnCallDispatchService(new FakeCoverage([rotation]), tickets, events);

    const result = await service.dispatch({
      ticketId: ticket.id,
      actor: regionalLead,
      occurredAt: new Date("2026-07-22T08:00:00.000Z"),
    });

    expect(result.assignee.email).toBe("primary@ctin.vn");
    expect(tickets.updates).toEqual([{ assigneeEmail: "primary@ctin.vn", status: "Assigned" }]);
    expect(events.items[0]).toMatchObject({ type: "Assigned", ticketId: ticket.id });
  });

  it("selects the backup engineer when the primary is unavailable", async () => {
    const service = new OnCallDispatchService(
      new FakeCoverage([rotation]),
      new FakeTickets(),
      new FakeEvents(),
    );

    const result = await service.dispatch({
      ticketId: ticket.id,
      actor: regionalLead,
      occurredAt: new Date("2026-07-22T08:00:00.000Z"),
      unavailableEmails: ["primary@ctin.vn"],
    });

    expect(result.assignee.email).toBe("backup@ctin.vn");
    expect(result.role).toBe("Backup");
  });
});
