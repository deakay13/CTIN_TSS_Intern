import { mapReadModelToQueueItem, mapReadModelToTicket } from "@features/tickets/adapters/TicketUiReadModelMapper";

describe("TicketUiReadModelMapper", () => {
  it("preserves canonical ticket data without presentation fallbacks", () => {
    const model = {
      id: 7, ticketCode: "TSS-7", source: "Manual", status: "InProgress", subject: "Network", description: "Down",
      requesterEmail: "requester@ctin.vn", severityId: 2, projectId: 3, customerId: 4, priority: "P1", ticketType: "Incident",
      slaSnapshot: { state: "AtRisk" }, version: "9",
    } as any;
    expect(mapReadModelToTicket(model)).toMatchObject({ id: 7, ticketNumber: "TSS-7", status: "InProgress", requesterEmail: "requester@ctin.vn" });
    expect(mapReadModelToQueueItem(model)).toMatchObject({ ticketNumber: "TSS-7", slaState: "AtRisk", slaElapsedPercent: undefined });
  });
});
