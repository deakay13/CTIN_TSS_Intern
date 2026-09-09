import { AadHttpClient } from "@microsoft/sp-http";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ITicketCommunicationCommandTransport } from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import type { ITicketCommunicationCommandEnvelope, ITicketCommunicationTransportResult } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import {
  TICKET_COMMUNICATION_ERROR_CODES,
  TicketCommunicationError,
} from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { validateTicketCommunicationTransportConfig } from "./TicketCommunicationTransportConfig";

interface ITransportResponse {
  readonly status: number;
  readonly statusText?: string;
  readonly ok: boolean;
  readonly headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
}

interface IResponseErrorDetails {
  readonly errorCode?: string;
  readonly errorMessage?: string;
}

const safeDiagnosticText = (value: unknown, maxLength: number): string | undefined => {
  if (typeof value !== "string" || !value.trim()) return undefined;
  return value.trim()
    .replace(/(Bearer\s+)[^\s]+/gi, "$1[redacted]")
    .replace(/([?&](?:sig|signature|token|access_token)=)[^&\s]+/gi, "$1[redacted]")
    .slice(0, maxLength);
};

const readResponseError = async (response: ITransportResponse): Promise<IResponseErrorDetails> => {
  try {
    const payload = await response.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return {};
    const root = payload as Record<string, unknown>;
    const nested = root.error && typeof root.error === "object" && !Array.isArray(root.error)
      ? root.error as Record<string, unknown>
      : undefined;
    return {
      errorCode: safeDiagnosticText(nested?.code ?? root.errorCode ?? root.code, 120),
      errorMessage: safeDiagnosticText(nested?.message ?? root.message ?? root.error_description, 500),
    };
  } catch {
    return {};
  }
};

export class AuthenticatedTicketCommunicationTransport implements ITicketCommunicationCommandTransport {
  public constructor(
    private readonly context: WebPartContext,
    private readonly endpoint: string,
    private readonly resource: string,
  ) {}

  public async send(command: ITicketCommunicationCommandEnvelope): Promise<ITicketCommunicationTransportResult> {
    const startedAt = Date.now();
    const config = validateTicketCommunicationTransportConfig(this.endpoint, this.resource);
    if (!config.valid || !config.endpoint || !config.resource) {
      this.logFailure(command, "configuration", startedAt, {
        errorCode: "TKT_COMM_DELIVERY_FAILED",
        errorMessage: config.reason || "Cấu hình gửi email không hợp lệ.",
      });
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", config.reason || "Cấu hình gửi email không hợp lệ.");
    }
    const endpoint = config.endpoint;
    const resource = config.resource;

    let client: AadHttpClient;
    try {
      client = await this.context.aadHttpClientFactory.getClient(resource);
    } catch (caught) {
      this.logFailure(command, "oauth_client", startedAt, {
        errorCode: this.aadErrorCode(caught) || "TKT_COMM_DELIVERY_FAILED",
      }, endpoint);
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", "Không thể khởi tạo kết nối đến dịch vụ email.");
    }

    let response: ITransportResponse;
    try {
      response = await client.post(endpoint, AadHttpClient.configurations.v1, {
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
    } catch (caught) {
      this.logFailure(command, "request", startedAt, {
        errorCode: this.aadErrorCode(caught) || "TKT_COMM_DELIVERY_UNCERTAIN",
      }, endpoint);
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_UNCERTAIN", "Không xác định được dịch vụ email đã nhận lệnh hay chưa; cần đối soát trước khi thử lại.");
    }
    if (response.status === 401 || response.status === 403) {
      const details = await readResponseError(response);
      this.logFailure(command, "response", startedAt, {
        ...details,
        status: response.status,
        statusText: safeDiagnosticText(response.statusText, 120),
        requestId: this.responseHeader(response, "x-ms-request-id", "x-ms-correlation-request-id", "request-id"),
        flowRunId: this.responseHeader(response, "x-ms-flow-run-id"),
      }, endpoint);
      throw new TicketCommunicationError("TKT_COMM_PERMISSION_DENIED", "Dịch vụ email từ chối quyền truy cập.");
    }
    if (!response.ok) {
      const details = await readResponseError(response);
      this.logFailure(command, "response", startedAt, {
        ...details,
        status: response.status,
        statusText: safeDiagnosticText(response.statusText, 120),
        requestId: this.responseHeader(response, "x-ms-request-id", "x-ms-correlation-request-id", "request-id"),
        flowRunId: this.responseHeader(response, "x-ms-flow-run-id"),
      }, endpoint);
      if (response.status === 409) {
        throw new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Lệnh gửi email xung đột với trạng thái hiện tại.");
      }
      throw new TicketCommunicationError(
        response.status === 408 || response.status === 504 ? "TKT_COMM_DELIVERY_UNCERTAIN" : "TKT_COMM_DELIVERY_FAILED",
        response.status === 408 || response.status === 504 ? "Chưa xác định được kết quả gửi email; cần đối soát trước khi thử lại." : "Không thể gửi email qua dịch vụ được bảo vệ.",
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

  private aadErrorCode(value: unknown): string | undefined {
    return value instanceof Error ? value.message.match(/\bAADSTS\d+\b/)?.[0] : undefined;
  }

  private responseHeader(response: ITransportResponse, ...names: readonly string[]): string | undefined {
    for (const name of names) {
      const value = safeDiagnosticText(response.headers?.get(name), 160);
      if (value) return value;
    }
    return undefined;
  }

  private logFailure(
    command: ITicketCommunicationCommandEnvelope,
    stage: "configuration" | "oauth_client" | "request" | "response",
    startedAt: number,
    details: IResponseErrorDetails & {
      readonly status?: number;
      readonly statusText?: string;
      readonly requestId?: string;
      readonly flowRunId?: string;
    },
    endpoint?: string,
  ): void {
    let endpointHost: string | undefined;
    let endpointPath: string | undefined;
    try {
      const parsed = endpoint ? new URL(endpoint) : undefined;
      endpointHost = parsed?.host;
      endpointPath = parsed?.pathname;
    } catch {
      // Invalid endpoints are reported by stage without echoing their raw value.
    }
    const diagnostic = {
      event: "transport_failure",
      version: 1,
      stage,
      durationMs: Math.max(0, Date.now() - startedAt),
      operation: command.operation,
      messageKey: command.messageKey,
      correlationId: command.correlationId,
      ...(endpointHost ? { endpointHost } : {}),
      ...(endpointPath ? { endpointPath } : {}),
      ...details,
    };
    try {
      console.error("[TSS_TICKET_COMMUNICATION]", JSON.stringify(diagnostic));
    } catch {
      // Diagnostics must never change delivery behavior.
    }
  }
}
