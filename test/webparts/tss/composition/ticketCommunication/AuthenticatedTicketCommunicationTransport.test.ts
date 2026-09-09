import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ITicketCommunicationCommandEnvelope } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { AuthenticatedTicketCommunicationTransport } from "../../../../../src/webparts/tss/composition/ticketCommunication/AuthenticatedTicketCommunicationTransport";

const command: ITicketCommunicationCommandEnvelope = {
  contractVersion: "1.0",
  operation: "SendOutbound",
  idempotencyKey: "send-1",
  messageKey: "MSG-1",
  threadKey: "TKT-1-CUSTOMER",
  audience: "Customer",
  correlationId: "corr-1",
};

describe("AuthenticatedTicketCommunicationTransport", () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it("forwards ReconcileOutbound and the original keys without substituting retry", async () => {
    const envelope: ITicketCommunicationCommandEnvelope = { ...command, operation: "ReconcileOutbound" };
    const post = jest.fn().mockResolvedValue({ ok: true, status: 202, json: async () => ({
      contractVersion: "1.0", idempotencyKey: envelope.idempotencyKey, messageKey: envelope.messageKey,
      correlationId: envelope.correlationId, outcome: "Accepted", deliveryStatus: "Processing",
      safeErrorCode: "TKT_COMM_DELIVERY_UNCERTAIN",
    }) });
    const context = { aadHttpClientFactory: { getClient: jest.fn().mockResolvedValue({ post }) } } as unknown as WebPartContext;
    await expect(new AuthenticatedTicketCommunicationTransport(context, "https://gateway.example/command", "api://gateway").send(envelope))
      .resolves.toMatchObject({ outcome: "Accepted", deliveryStatus: "Processing" });
    expect(post).toHaveBeenCalledTimes(1);
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual(envelope);
  });
  it("rejects signed or non-HTTPS endpoints before requesting a client", async () => {
    const getClient = jest.fn();
    const context = { aadHttpClientFactory: { getClient } } as unknown as WebPartContext;

    await expect(new AuthenticatedTicketCommunicationTransport(context, "https://flow.example/run?sig=secret", "api://flow").send(command))
      .rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
    await expect(new AuthenticatedTicketCommunicationTransport(context, "http://flow.example/run", "api://flow").send(command))
      .rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED" });
    expect(getClient).not.toHaveBeenCalled();
  });

  it("validates the external result identity and allowed fields", async () => {
    const post = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        contractVersion: "1.0", idempotencyKey: "send-1", outcome: "Sent",
        messageKey: "MSG-OTHER", correlationId: "corr-1", unexpected: "value",
      }),
    });
    const context = {
      aadHttpClientFactory: { getClient: jest.fn().mockResolvedValue({ post }) },
    } as unknown as WebPartContext;

    await expect(new AuthenticatedTicketCommunicationTransport(context, "https://flow.example/run", "api://flow").send(command))
      .rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_UNCERTAIN" });
  });

  it("maps network uncertainty and conflict responses to safe domain errors", async () => {
    const context = {
      aadHttpClientFactory: { getClient: jest.fn().mockResolvedValue({ post: jest.fn().mockRejectedValue(new Error("raw network detail")) }) },
    } as unknown as WebPartContext;
    await expect(new AuthenticatedTicketCommunicationTransport(context, "https://flow.example/run", "api://flow").send(command))
      .rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_UNCERTAIN" });

    const conflictContext = {
      aadHttpClientFactory: { getClient: jest.fn().mockResolvedValue({ post: jest.fn().mockResolvedValue({ ok: false, status: 409 }) }) },
    } as unknown as WebPartContext;
    await expect(new AuthenticatedTicketCommunicationTransport(conflictContext, "https://flow.example/run", "api://flow").send(command))
      .rejects.toMatchObject({ code: "TKT_COMM_CONCURRENCY_CONFLICT" });
  });
  it("distinguishes client-acquisition failure from uncertain post", async () => {
    const getClient = jest.fn().mockRejectedValue(new Error("Token fetch failed"));
    const context = { aadHttpClientFactory: { getClient } } as unknown as WebPartContext;
    await expect(new AuthenticatedTicketCommunicationTransport(context, "https://flow.example/run", "api://flow").send(command))
      .rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_FAILED", message: "Không thể khởi tạo kết nối đến dịch vụ email." });
  });
  it("succeeds with valid synthetic OAuth URL and exact key-only command", async () => {
    const post = jest.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({
        contractVersion: "1.0", idempotencyKey: "send-1", outcome: "Accepted",
        messageKey: "MSG-1", deliveryStatus: "Pending", correlationId: "corr-1",
      }),
    });
    const getClient = jest.fn().mockResolvedValue({ post });
    const context = { aadHttpClientFactory: { getClient } } as unknown as WebPartContext;

    const transport = new AuthenticatedTicketCommunicationTransport(context, "https://flow.example/api?api-version=1.0", "https://service.flow.microsoft.com/ ");
    const result = await transport.send(command);

    expect(getClient).toHaveBeenCalledWith("https://service.flow.microsoft.com/");
    expect(post).toHaveBeenCalledWith(
      "https://flow.example/api?api-version=1.0",
      expect.anything(),
      expect.objectContaining({
        body: JSON.stringify(command),
      })
    );
    expect(result.outcome).toBe("Accepted");
  });

  it("handles empty 202/unreadable response as uncertain", async () => {
    const post = jest.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => { throw new Error("empty body"); },
    });
    const context = { aadHttpClientFactory: { getClient: jest.fn().mockResolvedValue({ post }) } } as unknown as WebPartContext;
    await expect(new AuthenticatedTicketCommunicationTransport(context, "https://flow.example/api?api-version=1.0", "https://service.flow.microsoft.com/").send(command))
      .rejects.toMatchObject({ code: "TKT_COMM_DELIVERY_UNCERTAIN" });
  });

  it("writes a safe JSON diagnostic when Power Automate denies the request", async () => {
    const context = {
      aadHttpClientFactory: {
        getClient: jest.fn().mockResolvedValue({
          post: jest.fn().mockResolvedValue({
            ok: false,
            status: 403,
            statusText: "Forbidden",
            headers: { get: (name: string) => name === "x-ms-request-id" ? "request-403" : null },
            json: async () => ({
              error: { code: "TriggerAuthorizationFailed", message: "Caller is not allowed." },
              token: "must-not-be-logged",
            }),
          }),
        }),
      },
    } as unknown as WebPartContext;

    await expect(new AuthenticatedTicketCommunicationTransport(
      context,
      "https://flow.example/command?api-version=1",
      "https://service.flow.microsoft.com/",
    ).send(command)).rejects.toMatchObject({ code: "TKT_COMM_PERMISSION_DENIED" });

    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError.mock.calls[0][0]).toBe("[TSS_TICKET_COMMUNICATION]");
    const diagnostic = JSON.parse(String(consoleError.mock.calls[0][1]));
    expect(diagnostic).toMatchObject({
      event: "transport_failure",
      stage: "response",
      status: 403,
      statusText: "Forbidden",
      errorCode: "TriggerAuthorizationFailed",
      errorMessage: "Caller is not allowed.",
      requestId: "request-403",
      operation: "SendOutbound",
      messageKey: "MSG-1",
      correlationId: "corr-1",
      endpointHost: "flow.example",
      endpointPath: "/command",
    });
    expect(JSON.stringify(diagnostic)).not.toContain("must-not-be-logged");
    expect(typeof diagnostic.durationMs).toBe("number");
  });
});
