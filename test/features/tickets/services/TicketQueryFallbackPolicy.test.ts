import type { ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";
import { createTicketQueryFallbackPage } from "@features/tickets/services/policies/TicketQueryFallbackPolicy";

const ticket = (id: number, overrides: Partial<ITicketReadModel> = {}): ITicketReadModel => ({
  id,
  ticketCode: `TSS-${id}`,
  subject: `Subject ${id}`,
  source: "Portal",
  status: "New",
  approvalStatus: "NotRequired",
  customerId: 0,
  projectId: 0,
  priority: "Normal",
  ticketType: "Incident",
  createdAt: new Date(`2026-01-0${id}T00:00:00.000Z`),
  version: "1",
  ...overrides,
} as ITicketReadModel);

describe("createTicketQueryFallbackPage", () => {
  it("applies compatibility filters before bounded paging", () => {
    const page = createTicketQueryFallbackPage([
      ticket(1, { customerId: 1, requesterEmail: "engineer@ctin.vn" }),
      ticket(2, { customerId: 1, requesterEmail: "other@ctin.vn" }),
      ticket(3, { customerId: 2, requesterEmail: "engineer@ctin.vn" }),
    ], { customerId: 1, participantEmail: "engineer@ctin.vn", pageSize: 1 });

    expect(page.items.map((item) => item.id)).toEqual([1]);
    expect(page.hasNextPage).toBe(false);
  });
});
