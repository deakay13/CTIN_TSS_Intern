import type { ITicketCommunicationThread } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { CommunicationThreadPolicy } from "@features/ticketCommunication/policies/CommunicationThreadPolicy";

const customer: ITicketCommunicationThread = {
  id: 1, version: "1", threadKey: "CUS-1", ticketId: 10, audience: "Customer",
  senderMailbox: "flow.erp@ctin.vn", status: "Active", hasNewInbound: false, idempotencyKey: "open-1",
};

describe("CommunicationThreadPolicy", () => {
  const policy = new CommunicationThreadPolicy();

  it("enforces one Customer thread per Ticket", () => {
    expect(() => policy.assertCreate({
      threadKey: "CUS-2", ticketId: 10, audience: "Customer", senderMailbox: "flow.erp@ctin.vn",
      status: "Draft", idempotencyKey: "open-2",
    }, [customer])).toThrow("đã có luồng trao đổi Khách hàng");
  });

  it("requires Vendor and profile for Vendor threads", () => {
    expect(() => policy.assertCreate({
      threadKey: "VEN-1", ticketId: 10, audience: "Vendor", senderMailbox: "noc@ctin.vn",
      status: "Draft", idempotencyKey: "open-vendor",
    }, [])).toThrow("cần Vendor và cấu hình mailbox");
  });

  it("rejects RMA links to Customer threads", () => {
    expect(() => policy.assertRmaLink(customer, 10, 22)).toThrow("RMA không khớp");
  });
});
