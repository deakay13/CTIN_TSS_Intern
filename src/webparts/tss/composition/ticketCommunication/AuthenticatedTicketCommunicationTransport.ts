import { AadHttpClient } from "@microsoft/sp-http";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ITicketCommunicationCommandTransport } from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import type { ITicketCommunicationCommandEnvelope, ITicketCommunicationTransportResult } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import {
  TICKET_COMMUNICATION_ERROR_CODES,
  TicketCommunicationError,
} from "@features/ticketCommunication/contracts/TicketCommunicationContracts";

export class AuthenticatedTicketCommunicationTransport implements ITicketCommunicationCommandTransport {
  public constructor(
    private readonly context: WebPartContext,
    private readonly endpoint: string,
    private readonly resource: string,
  ) {}

  public async send(command: ITicketCommunicationCommandEnvelope): Promise<ITicketCommunicationTransportResult> {
    const endpoint = this.validEndpoint();
    const resource = this.resource.trim();
    if (!resource) throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Chưa cấu hình OAuth resource cho luồng email.");
    let response: { readonly status: number; readonly ok: boolean; json(): Promise<unknown> };
    try {
      const client = await this.context.aadHttpClientFactory.getClient(resource);
      response = await client.post(endpoint, AadHttpClient.configurations.v1, {
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
    } catch {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_UNCERTAIN", "Không xác định được endpoint đã nhận lệnh gửi email hay chưa; cần đối soát trước khi thử lại.");
    }
    if (response.status === 401 || response.status === 403) {
      throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Endpoint gửi email từ chối quyền truy cập.");
    }
    if (!response.ok) {
      if (response.status === 409) {
        throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Lệnh gửi email xung đột với trạng thái hiện tại.");
      }
      throw new TicketCommunicationError(
        response.status === 408 || response.status === 504 ? "TKT_COMM_DELIVERY_UNCERTAIN" : "TKT_COMM_DELIVERY_FAILED",
        response.status === 408 || response.status === 504 ? "Chưa xác định được kết quả gửi email; cần đối soát trước khi thử lại." : "Không thể gửi email qua endpoint được bảo vệ.",
      );
    }
    let result: Partial<ITicketCommunicationTransportResult> & Record<string, unknown>;
    try {
      const payload = await response.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("invalid response");
      result = payload as Partial<ITicketCommunicationTransportResult> & Record<string, unknown>;
    } catch {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_UNCERTAIN", "Phản hồi gửi email không đọc được; cần đối soát trước khi thử lại.");
    }
    const allowedKeys = new Set(["contractVersion", "idempotencyKey", "outcome", "messageKey", "deliveryStatus", "safeErrorCode", "correlationId"]);
    const validOutcome = result.outcome === "Accepted" || result.outcome === "Sent" || result.outcome === "Failed";
    const validDeliveryStatus = result.deliveryStatus === undefined
      || ["Received", "Pending", "Processing", "Sent", "Failed", "DeadLetter"].indexOf(String(result.deliveryStatus)) >= 0;
    const validError = result.safeErrorCode === undefined
      || (typeof result.safeErrorCode === "string" && (TICKET_COMMUNICATION_ERROR_CODES as readonly string[]).indexOf(result.safeErrorCode) >= 0);
    if (Object.keys(result).some((key) => !allowedKeys.has(key))
      || result.contractVersion !== "1.0"
      || result.idempotencyKey !== command.idempotencyKey
      || result.correlationId !== command.correlationId
      || (result.messageKey !== undefined && result.messageKey !== command.messageKey)
      || !validOutcome
      || !validDeliveryStatus
      || !validError) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_UNCERTAIN", "Phản hồi gửi email không đúng hợp đồng v1.");
    }
    return result as ITicketCommunicationTransportResult;
  }

  private validEndpoint(): string {
    const value = this.endpoint.trim();
    if (!value) throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Chức năng gửi email chưa được cấu hình.");
    try {
      const parsed = new URL(value);
      const signedKeys = new Set(["sig", "signature", "token", "access_token"]);
      let hasSignedSecret = false;
      parsed.searchParams.forEach((_entry, key) => { if (signedKeys.has(key.toLowerCase())) hasSignedSecret = true; });
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || hasSignedSecret) throw new Error("unsafe");
      return parsed.toString();
    } catch {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Endpoint gửi email không hợp lệ hoặc chứa signed secret.");
    }
  }
}
