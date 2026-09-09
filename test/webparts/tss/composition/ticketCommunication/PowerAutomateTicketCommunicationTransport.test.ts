import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type {
  ITicketCommunicationCommandEnvelope,
  ITicketCommunicationMessage,
} from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import {
  PowerAutomateTicketCommunicationTransport,
  validateTicketCommunicationEmailConfig,
} from "../../../../../src/webparts/tss/composition/ticketCommunication/PowerAutomateTicketCommunicationTransport";

const siteUrl = "https://mock.sharepoint.com/sites/tss";
const library = "TSS_TicketCommunicationArchive";
const archiveRoot = `${siteUrl}/${library}/ticket/TSS-10/thread/TKT-10-CUSTOMER/message/MSG-1`;

const createMessage = (patch: Partial<ITicketCommunicationMessage> = {}): ITicketCommunicationMessage => ({
  id: 1,
  version: '"1"',
  messageKey: "MSG-1",
  threadId: 7,
  threadKey: "TKT-10-CUSTOMER",
  ticketId: 10,
  direction: "Outbound",
  fromAddress: "flow.erp@ctin.vn",
  to: [
    { address: "tester03@ctin.vn", displayName: "Tester 03", source: "Manual" },
    { address: "tester04@ctin.vn", source: "Manual" },
  ],
  cc: [{ address: "copy@ctin.vn", displayName: "Copy", source: "Manual" }],
  replyTo: [{ address: "flow.erp@ctin.vn", source: "Manual" }],
  subject: "DEMO EMAIL",
  bodyPreview: "Demo",
  bodyContentUrl: `${archiveRoot}/body.html`,
  attachments: [{
    attachmentKey: "ATT-1",
    fileName: "demo.txt",
    contentType: "text/plain",
    size: 4,
    url: `${archiveRoot}/attachments/ATT-1-demo.txt`,
    archiveStatus: "Succeeded",
  }],
  archiveStatus: "Succeeded",
  archiveRetryCount: 0,
  deliveryStatus: "Pending",
  notificationLogId: 42,
  references: [],
  actorEmail: "agent@ctin.vn",
  occurredAt: "2026-09-08T00:00:00.000Z",
  correlationId: "corr-1",
  idempotencyKey: "send-1",
  ...patch,
});

const command: ITicketCommunicationCommandEnvelope = {
  contractVersion: "1.0",
  operation: "SendOutbound",
  idempotencyKey: "send-1",
  messageKey: "MSG-1",
  threadKey: "TKT-10-CUSTOMER",
  audience: "Customer",
  correlationId: "corr-1",
};

const setup = (message = createMessage(), sent = true) => {
  const spHttpClient = {
    get: jest.fn(async (url: string) => url.endsWith("body.html")
      ? { ok: true, status: 200, text: async () => "<p>Archived body</p>" }
      : { ok: true, status: 200, arrayBuffer: async () => Uint8Array.from([116, 101, 115, 116]).buffer }),
  };
  const messages = { getByMessageKey: jest.fn().mockResolvedValue(message) };
  const tickets = { getTicket: jest.fn().mockResolvedValue({ ticketId: 10, ticketCode: "TSS-10" }) };
  const archive = { resolveAuthorizedUrl: jest.fn(async ({ url }: { readonly url: string }) => url) };
  const sender = { sendEmail: jest.fn().mockResolvedValue(sent) };
  const transport = new PowerAutomateTicketCommunicationTransport(
    { spHttpClient } as unknown as WebPartContext,
    messages,
    tickets,
    archive,
    sender,
    siteUrl,
    library,
  );
  return { transport, spHttpClient, messages, tickets, archive, sender };
};

describe("PowerAutomateTicketCommunicationTransport", () => {
  it("maps archived content, recipients and attachments to the shared email payload", async () => {
    const f = setup();

    await expect(f.transport.send(command)).resolves.toMatchObject({
      outcome: "Sent",
      deliveryStatus: "Sent",
      messageKey: "MSG-1",
      correlationId: "corr-1",
    });

    expect(f.tickets.getTicket).toHaveBeenCalledWith(10, "agent@ctin.vn");
    expect(f.sender.sendEmail).toHaveBeenCalledWith(expect.objectContaining({
      receiver: { email: "tester03@ctin.vn; tester04@ctin.vn", name: "Tester 03" },
      cc: [{ email: "copy@ctin.vn", name: "Copy" }],
      sender: { email: "flow.erp@ctin.vn", name: "flow.erp@ctin.vn" },
      subject: "DEMO EMAIL",
      emailContent: "<p>Archived body</p>",
      idempotencyKey: "send-1",
      notificationLogId: 42,
      ticketId: 10,
      ticketCode: "TSS-10",
      attachments: [{ fileName: "demo.txt", fileContent: "dGVzdA==" }],
    }));
  });

  it("rejects an unsafe archive URL without reading or sending", async () => {
    const f = setup(createMessage({ bodyContentUrl: "https://evil.example/body.html" }));

    await expect(f.transport.send(command)).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
    expect(f.spHttpClient.get).not.toHaveBeenCalled();
    expect(f.sender.sendEmail).not.toHaveBeenCalled();
  });

  it("rejects missing archived body data", async () => {
    const f = setup(createMessage({ bodyContentUrl: undefined }));

    await expect(f.transport.send(command)).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
    expect(f.sender.sendEmail).not.toHaveBeenCalled();
  });

  it("fails the whole send when a successful archived attachment cannot be loaded", async () => {
    const f = setup();
    f.spHttpClient.get.mockImplementation(async (url: string) => url.endsWith("body.html")
      ? { ok: true, status: 200, text: async () => "<p>Archived body</p>" }
      : { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });

    await expect(f.transport.send(command)).rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
    expect(f.sender.sendEmail).not.toHaveBeenCalled();
  });

  it("returns Failed when the shared sender reports failure", async () => {
    const f = setup(createMessage({ attachments: [] }), false);
    await expect(f.transport.send(command)).resolves.toMatchObject({ outcome: "Failed", deliveryStatus: "Failed" });
  });

  it("does not send again while reconciling an uncertain delivery", async () => {
    const f = setup();
    await expect(f.transport.send({ ...command, operation: "ReconcileOutbound" }))
      .resolves.toMatchObject({ outcome: "NeedsReview", deliveryStatus: undefined });
    expect(f.messages.getByMessageKey).not.toHaveBeenCalled();
    expect(f.sender.sendEmail).not.toHaveBeenCalled();
  });
});

describe("validateTicketCommunicationEmailConfig", () => {
  it("accepts the existing HTTPS signed flow URL", () => {
    expect(validateTicketCommunicationEmailConfig("https://flow.example/invoke?sig=secret").valid).toBe(true);
  });

  it.each(["", "not-a-url", "http://flow.example/invoke", "https://user:pass@flow.example/invoke", "https://flow.example/invoke#fragment"])(
    "rejects invalid shared endpoint %p",
    (value) => expect(validateTicketCommunicationEmailConfig(value).valid).toBe(false),
  );
});
