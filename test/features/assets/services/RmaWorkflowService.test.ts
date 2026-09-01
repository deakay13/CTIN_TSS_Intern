import type { ISupportAccess } from "@features/supportAccess";
import type { ITicket, ITicketEvent, ITicketEventRepository, ITicketRepository } from "@features/tickets";
import RmaWorkflowService, {
  type IAssetRmaRepository,
  type IAssetRmaTimelineRepository,
  type IAssetRmaCase,
} from "@features/assets/services/RmaWorkflowService";
import type { IAssetRmaEvent } from "@features/assets/models/IAssetRmaCase";

const lead: ISupportAccess = {
  email: "lead@ctin.vn",
  displayName: "Regional lead",
  isActive: true,
  roles: ["RegionalLead"],
  permittedRegions: ["North"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const ticket: ITicket = {
  id: 11,
  ticketNumber: "TSS-000011",
  source: "Email",
  status: "InProgress",
  region: "North",
  summary: "Disk failure",
  requesterEmail: "requester@example.test",
};

const openedCase: IAssetRmaCase = {
  id: 17,
  ticketId: ticket.id,
  assetId: 21,
  originalSerialNumber: "SERIAL-OLD",
  status: "Opened",
  openedAt: new Date("2026-07-22T08:00:00.000Z"),
};

class FakeRmaCases implements IAssetRmaRepository {
  public updates: Array<Partial<IAssetRmaCase>> = [];

  public constructor(private current: IAssetRmaCase = openedCase) {}

  public async getById(): Promise<IAssetRmaCase | undefined> {
    return this.current;
  }

  public async getAllCases(): Promise<IAssetRmaCase[]> {
    return [this.current];
  }

  public async create(input: Omit<IAssetRmaCase, "id">): Promise<IAssetRmaCase> {
    this.current = { ...input, id: openedCase.id };
    return this.current;
  }

  public async update(_id: number, changes: Partial<IAssetRmaCase>): Promise<IAssetRmaCase> {
    this.updates.push(changes);
    this.current = { ...this.current, ...changes };
    return this.current;
  }
}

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

class FakeTimeline implements IAssetRmaTimelineRepository {
  public readonly items: IAssetRmaEvent[] = [];

  public async getEvents(): Promise<readonly IAssetRmaEvent[]> { return this.items; }

  public async append(event: Omit<IAssetRmaEvent, "id">): Promise<void> {
    this.items.push({ ...event, id: this.items.length + 1 });
  }
}

describe("RmaWorkflowService", () => {
  it("rejects an invalid RMA status transition", async () => {
    const service = new RmaWorkflowService(new FakeRmaCases(), new FakeTickets(), new FakeEvents(), new FakeTimeline());

    await expect(
      service.transition({
        rmaCaseId: openedCase.id,
        actor: lead,
        status: "Closed",
      }),
    ).rejects.toThrow("not allowed");
  });

  it("records a replacement serial as immutable lineage", async () => {
    const cases = new FakeRmaCases({ ...openedCase, status: "VendorAuthorized" });
    const events = new FakeEvents();
    const service = new RmaWorkflowService(cases, new FakeTickets(), events, new FakeTimeline());

    const result = await service.transition({
      rmaCaseId: openedCase.id,
      actor: lead,
      status: "ReplacementReceived",
      replacementSerialNumber: "SERIAL-NEW",
    });

    expect(result.originalSerialNumber).toBe("SERIAL-OLD");
    expect(result.replacementSerialNumber).toBe("SERIAL-NEW");
    expect(events.items[0]).toMatchObject({ type: "RmaUpdated", ticketId: ticket.id });
  });
});
