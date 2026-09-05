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
});
