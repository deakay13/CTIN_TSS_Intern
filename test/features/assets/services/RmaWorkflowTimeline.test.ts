import type { ISupportAccess } from "@features/supportAccess";
import type { ITicket, ITicketEventRepository, ITicketRepository } from "@features/tickets";
import RmaWorkflowService, { type IAssetRmaRepository, type IAssetRmaTimelineRepository } from "@features/assets/services/RmaWorkflowService";
import type { IAssetRmaCase, IAssetRmaEvent } from "@features/assets/models/IAssetRmaCase";

const actor: ISupportAccess = { email: "lead@example.test", displayName: "Lead", isActive: true, roles: ["RegionalLead"], permittedRegions: ["North"], permittedSupportProjectIds: [], skillIds: [] };
const ticket: ITicket = { id: 21, ticketNumber: "TSS-21", source: "Portal", status: "InProgress", region: "North", summary: "Disk failure", requesterEmail: "requester@example.test" };
const rmaCase: IAssetRmaCase = { id: 31, ticketId: ticket.id, assetId: 10, originalSerialNumber: "OLD", status: "VendorAuthorized", openedAt: new Date("2026-08-01T00:00:00.000Z") };

class Cases implements IAssetRmaRepository {
  public async getById(): Promise<IAssetRmaCase | undefined> { return rmaCase; }
  public async getAllCases(): Promise<IAssetRmaCase[]> { return [rmaCase]; }
  public async create(input: Omit<IAssetRmaCase, "id">): Promise<IAssetRmaCase> { return { ...input, id: 32 }; }
  public async update(_id: number, changes: Partial<IAssetRmaCase>): Promise<IAssetRmaCase> { return { ...rmaCase, ...changes }; }
}
class Tickets implements ITicketRepository { public async getById(): Promise<ITicket | undefined> { return ticket; } public async update(): Promise<ITicket> { return ticket; } }
class TicketEvents implements ITicketEventRepository { public async append(): Promise<void> { return; } }
class Timeline implements IAssetRmaTimelineRepository {
  public readonly events: IAssetRmaEvent[] = [];
  public async append(event: Omit<IAssetRmaEvent, "id">): Promise<void> { this.events.push({ ...event, id: this.events.length + 1 }); }
  public async getEvents(): Promise<readonly IAssetRmaEvent[]> { return this.events; }
}

describe("RmaWorkflowService timeline", () => {
  it("records an immutable transition event with status lineage", async () => {
    const timeline = new Timeline();
    const service = new RmaWorkflowService(new Cases(), new Tickets(), new TicketEvents(), timeline);
    await service.transition({ rmaCaseId: rmaCase.id, actor, status: "ReplacementReceived", replacementSerialNumber: "NEW", occurredAt: new Date("2026-08-02T00:00:00.000Z") });
    expect(timeline.events).toMatchObject([{ rmaCaseId: rmaCase.id, fromStatus: "VendorAuthorized", toStatus: "ReplacementReceived", changes: { replacementSerialNumber: "NEW" } }]);
  });
});
