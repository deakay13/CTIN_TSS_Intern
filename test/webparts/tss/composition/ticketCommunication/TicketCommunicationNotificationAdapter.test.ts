import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { TicketCommunicationNotificationAdapter } from "../../../../../src/webparts/tss/composition/ticketCommunication/TicketCommunicationNotificationAdapter";

describe("TicketCommunicationNotificationAdapter", () => {
  it("uses the existing NotificationLog email-reply Choice and an idempotent MessageKey", async () => {
    const adapter = new TicketCommunicationNotificationAdapter({} as WebPartContext);
    const testAdapter = adapter as unknown as {
      getItems: jest.Mock;
      addWithoutRetry: jest.Mock;
    };
    testAdapter.getItems = jest.fn().mockResolvedValue({ items: [] });
    testAdapter.addWithoutRetry = jest.fn().mockResolvedValue(17);

    await expect(adapter.enqueueOutbound({
      messageKey: "MSG-17",
      ticketId: 7,
      senderMailbox: "flow.erp@ctin.vn",
      to: ["customer@example.com"],
      cc: [],
      correlationId: "corr-17",
    })).resolves.toEqual({ id: 17, created: true });

    expect(testAdapter.addWithoutRetry).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      EntityKey: "MSG-17",
      TicketIdId: 7,
      IdempotencyKey: "MSG-17",
      SourceModule: "TKT",
      Channel: "Email",
      ActionType: "SendEmailReply",
      Status: "Pending",
    }));
  });
});
