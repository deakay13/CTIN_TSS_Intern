import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IRmaRuntime } from "@features/rma";
import type { ITicketUiRuntime } from "@features/tickets";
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
    expect(overview).toMatchObject({ state: "Available", canOpenCustomer: true, canOpenVendor: true, canReconcileMessages: true });
    const thread = await runtime.ui.openCustomer(10, "open-customer:10");
    const result = await runtime.ui.send({
      threadId: thread.id, expectedThreadVersion: thread.version, operationKey: "send:10:1",
      to: ["customer@example.com"], cc: [], subject: "Cập nhật", bodyHtml: "<p>Nội dung</p>", attachments: [],
    });
    expect(result.deliveryStatus).toBe("Sent");
    await expect(runtime.ui.reconcile({ threadId: thread.id, messageKey: result.messageKey })).resolves.toEqual({ messageKey: result.messageKey, deliveryStatus: "Sent" });
    await expect(runtime.ui.loadMessages({ ticketId: 10, threadId: thread.id })).resolves.toHaveLength(1);
    await expect(runtime.ui.loadMessages({ ticketId: 11, threadId: thread.id }))
      .rejects.toThrow("Không có quyền xem lịch sử email.");
  });
  describe("blocks mutations on disabled live configuration without side effects", () => {
    const EnvConfig = require("@config/EnvConfig");
    const origData = EnvConfig.ENV_TSS_DATA_SOURCE;
    const origUrl = EnvConfig.ENV_POWER_AUTOMATE_FLOW_URL;

    afterEach(() => {
      EnvConfig.ENV_TSS_DATA_SOURCE = origData;
      EnvConfig.ENV_POWER_AUTOMATE_FLOW_URL = origUrl;
      jest.restoreAllMocks();
    });

    const cases = [
      { name: "missing URL", url: "   " },
      { name: "malformed URL", url: "not-a-url" },
      { name: "non-HTTPS URL", url: "http://invalid.url" },
      { name: "credentials in URL", url: "https://user:pass@invalid.url" },
      { name: "fragment in URL", url: "https://invalid.url#frag" },
    ];

    it.each(cases)("rejects $name before calling services", async ({ url }) => {
      EnvConfig.ENV_TSS_DATA_SOURCE = "sharepoint";
      EnvConfig.ENV_POWER_AUTOMATE_FLOW_URL = url;

      const context = {
        pageContext: { user: { email: "agent@ctin.vn" }, web: { absoluteUrl: "https://tenant.example/sites/tss" } },
        aadHttpClientFactory: { getClient: jest.fn() },
        spHttpClient: { get: jest.fn(), post: jest.fn(), fetch: jest.fn() },
      } as unknown as WebPartContext;

      const ticketUiRuntime = {
        queryService: {},
        actor: { email: "agent@ctin.vn" },
      } as unknown as ITicketUiRuntime;

      const runtime = createTicketCommunicationRuntime(context, { id: 1, displayName: "Kỹ sư", email: "agent@ctin.vn", loginName: "agent@ctin.vn" }, {} as IRmaRuntime, ticketUiRuntime);

      const spyOpenCustomer = jest.spyOn(runtime.threadService, "openCustomer");
      const spyOpenVendor = jest.spyOn(runtime.threadService, "openVendor");
      const spySend = jest.spyOn(runtime.messageService, "send");
      const spyRetry = jest.spyOn(runtime.messageService, "retry");
      const spyMarkRead = jest.spyOn(runtime.threadService, "markRead");

      // Verify overview and read API
      const overview = await runtime.ui.loadOverview(10);
      expect(overview.state).toBe("Unavailable");
      expect(overview.canReconcileMessages).toBe(false);
      const readApiResult = await runtime.readApi.getVendorThreadByRmaCaseId({ rmaCaseId: 1, ticketId: 10, actorEmail: "agent@ctin.vn" });
      expect(readApiResult.state).toBe("Unavailable");

      // Attempt mutations
      await expect(runtime.ui.openCustomer(10, "open:10")).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
      await expect(runtime.ui.openVendor({ ticketId: 10, vendorId: 1, mailboxProfileId: 1, operationKey: "v" })).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
      await expect(runtime.ui.send({ threadId: 1, expectedThreadVersion: "1", operationKey: "s", to: [], cc: [], subject: "", bodyHtml: "", attachments: [] })).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
      await expect(runtime.ui.retry({ threadId: 1, messageKey: "m" })).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
      await expect(runtime.ui.reconcile({ threadId: 1, messageKey: "m" })).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
      await expect(runtime.ui.markRead({ threadId: 1, expectedVersion: "1" })).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });

      expect(spyOpenCustomer).not.toHaveBeenCalled();
      expect(spyOpenVendor).not.toHaveBeenCalled();
      expect(spySend).not.toHaveBeenCalled();
      expect(spyRetry).not.toHaveBeenCalled();
      expect(spyMarkRead).not.toHaveBeenCalled();
      expect(context.aadHttpClientFactory.getClient).not.toHaveBeenCalled();
      expect(context.spHttpClient.get).not.toHaveBeenCalled();
      expect(context.spHttpClient.post).not.toHaveBeenCalled();
      expect(context.spHttpClient.fetch).not.toHaveBeenCalled();
    });
  });
});
