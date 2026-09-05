import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IRmaRuntime } from "@features/rma";
import { createTicketCommunicationRuntime } from "../../../../../src/webparts/tss/composition/ticketCommunication/createTicketCommunicationRuntime";

describe("Ticket Communication runtime", () => {
  it("composes a working mock runtime without SharePoint or external delivery", async () => {
    const context = {
      pageContext: {
        user: { email: "agent@ctin.vn" },
        web: { absoluteUrl: "https://tenant.example/sites/tss" },
      },
    } as unknown as WebPartContext;
    const runtime = createTicketCommunicationRuntime(context, {
      id: 1, displayName: "Kỹ sư", email: "agent@ctin.vn", loginName: "agent@ctin.vn",
    }, {} as IRmaRuntime);
    const overview = await runtime.ui.loadOverview(10);
    expect(overview).toMatchObject({ state: "Available", canOpenCustomer: true, canOpenVendor: true });
    const thread = await runtime.ui.openCustomer(10, "open-customer:10");
    const result = await runtime.ui.send({
      threadId: thread.id, expectedThreadVersion: thread.version, operationKey: "send:10:1",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Nội dung</p>", attachments: [],
    });
    expect(result.deliveryStatus).toBe("Sent");
    await expect(runtime.ui.loadMessages({ ticketId: 10, threadId: thread.id })).resolves.toHaveLength(1);
    await expect(runtime.ui.loadMessages({ ticketId: 11, threadId: thread.id }))
      .rejects.toThrow("Không có quyền xem lịch sử email.");
  });
});
