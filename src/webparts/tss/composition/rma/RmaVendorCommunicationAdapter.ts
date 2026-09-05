import type {
  IRmaCommunicationAccessResult,
  IRmaCommunicationEvidenceCandidate,
  IRmaCommunicationEvidenceReference,
  IRmaVendorCommunicationPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import { RmaDomainError } from "@features/rma/domain/RmaErrors";

export interface ITicketCommunicationReadApi {
  getVendorThreadByRmaCaseId(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
  }): Promise<
    | {
        state: "Available";
        thread?: {
          threadKey: string;
          ticketId: number;
          rmaCaseId: number;
          vendorId?: number;
          status: "Draft" | "Active" | "Closed" | "Error";
          lastMessageAt?: string;
          lastInboundAt?: string;
          lastOutboundAt?: string;
          hasNewInbound: boolean;
          openThreadUrl: string;
        };
      }
    | { state: "Forbidden" | "Unavailable" }
  >;
  listVendorEvidence(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
  }): Promise<readonly {
    threadKey: string;
    messageKey: string;
    attachmentKey?: string;
    label: string;
    occurredAt: string;
    url: string;
  }[]>;
}

/** Read-only anti-corruption layer around TKT Vendor Communication. */
export class RmaVendorCommunicationAdapter implements IRmaVendorCommunicationPort {
  public constructor(private api?: ITicketCommunicationReadApi) {}

  public setApi(api?: ITicketCommunicationReadApi): void {
    this.api = api;
  }

  public async getLinkedThread(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
  }): Promise<IRmaCommunicationAccessResult> {
    if (!this.api) return { state: "Unavailable" };
    const normalized = this.normalizeInput(input);
    const result = await this.api.getVendorThreadByRmaCaseId(normalized);
    if (result.state !== "Available") return { state: result.state };
    if (!result.thread) return { state: "Available" };
    if (result.thread.rmaCaseId !== input.rmaCaseId || result.thread.ticketId !== input.ticketId) {
      return { state: "Unavailable" };
    }
    const openThreadUrl = this.safeUrl(result.thread.openThreadUrl);
    if (!openThreadUrl) return { state: "Unavailable" };
    return {
      state: "Available",
      summary: {
        threadKey: result.thread.threadKey,
        ticketId: result.thread.ticketId,
        rmaCaseId: result.thread.rmaCaseId,
        vendorId: result.thread.vendorId,
        status: result.thread.status,
        lastMessageAt: result.thread.lastMessageAt,
        lastInboundAt: result.thread.lastInboundAt,
        lastOutboundAt: result.thread.lastOutboundAt,
        hasNewInbound: result.thread.hasNewInbound,
        openThreadUrl,
      },
    };
  }

  public async listEvidenceCandidates(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
  }): Promise<readonly IRmaCommunicationEvidenceCandidate[]> {
    if (!this.api) return [];
    const normalized = this.normalizeInput(input);
    const access = await this.getLinkedThread(normalized);
    if (access.state !== "Available" || !access.summary) return [];
    const rows = await this.api.listVendorEvidence(normalized);
    return rows
      .filter((row) => row.threadKey === access.summary?.threadKey)
      .flatMap((row): IRmaCommunicationEvidenceCandidate[] => {
        const url = this.safeUrl(row.url);
        if (!url || !row.threadKey || !row.messageKey || !row.label || !row.occurredAt) return [];
        return [{
          referenceKey: this.referenceKey(row.threadKey, row.messageKey, row.attachmentKey),
          source: "TicketCommunication",
          threadKey: row.threadKey,
          messageKey: row.messageKey,
          attachmentKey: row.attachmentKey,
          label: row.label,
          occurredAt: row.occurredAt,
          url,
        }];
      });
  }

  public async resolveEvidence(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
    referenceKeys: readonly string[];
  }): Promise<readonly IRmaCommunicationEvidenceReference[]> {
    const requested = Array.from(new Set(input.referenceKeys));
    if (requested.some((key) => !/^COMM:[^:]+:[^:]+(?:\:ATT\:[^:]+)?$/.test(key))) {
      throw this.invalidReference();
    }
    const candidates = await this.listEvidenceCandidates(input);
    const byKey = new Map(candidates.map((candidate) => [candidate.referenceKey, candidate]));
    if (requested.some((key) => !byKey.has(key))) throw this.invalidReference();
    return requested.map((key) => {
      const { url: _url, ...descriptor } = byKey.get(key) as IRmaCommunicationEvidenceCandidate;
      return descriptor;
    });
  }

  private normalizeInput<T extends { rmaCaseId: number; ticketId: number; actorEmail: string }>(input: T): T {
    return { ...input, actorEmail: input.actorEmail.trim().toLowerCase() };
  }

  private referenceKey(threadKey: string, messageKey: string, attachmentKey?: string): string {
    return attachmentKey
      ? `COMM:${encodeURIComponent(threadKey)}:${encodeURIComponent(messageKey)}:ATT:${encodeURIComponent(attachmentKey)}`
      : `COMM:${encodeURIComponent(threadKey)}:${encodeURIComponent(messageKey)}`;
  }

  private safeUrl(value: string): string | undefined {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (!trimmed) return undefined;
    if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" ? parsed.toString() : undefined;
    } catch (_caught) {
      return undefined;
    }
  }

  private invalidReference(): RmaDomainError {
    return new RmaDomainError(
      "RMA_COMMUNICATION_REFERENCE_INVALID",
      "Tham chiếu bằng chứng Communication không hợp lệ hoặc không còn quyền truy cập.",
    );
  }
}
