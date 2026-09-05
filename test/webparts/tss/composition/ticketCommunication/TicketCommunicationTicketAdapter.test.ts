import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ITicketActor, ITicketQueryService, ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";
import { TicketCommunicationTicketAdapter } from "../../../../../src/webparts/tss/composition/ticketCommunication/TicketCommunicationTicketAdapter";

describe("TicketCommunicationTicketAdapter", () => {
  it("uses the authorized Ticket query and rejects a different caller identity", async () => {
    const actor: ITicketActor = { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: [] };
    const ticket = {
      id: 10,
      ticketCode: "TSS-10",
      requesterEmail: "customer@example.com",
      participants: [],
    } as unknown as ITicketReadModel;
    const getDetail = jest.fn().mockResolvedValue(ticket);
    const queryService = { getDetail } as unknown as ITicketQueryService;
    const store = { appendActivity: jest.fn() };
    const context = {} as WebPartContext;
    const adapter = new TicketCommunicationTicketAdapter(context, store, "https://tenant.example/TSS.aspx", queryService, actor);

    await expect(adapter.getTicket(10, "other@ctin.vn")).resolves.toBeUndefined();
    expect(getDetail).not.toHaveBeenCalled();

    await expect(adapter.getTicket(10, "AGENT@CTIN.VN")).resolves.toMatchObject({
      ticketId: 10,
      requesterEmail: "customer@example.com",
      customerDomains: ["example.com"],
    });
    expect(getDetail).toHaveBeenCalledWith(10, actor);
  });
});
