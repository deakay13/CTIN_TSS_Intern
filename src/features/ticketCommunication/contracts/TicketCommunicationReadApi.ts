export type TicketCommunicationThreadAccessResult =
  | {
      readonly state: "Available";
      readonly thread?: {
        readonly threadKey: string;
        readonly ticketId: number;
        readonly rmaCaseId: number;
        readonly vendorId?: number;
        readonly status: "Draft" | "Active" | "Closed" | "Error";
        readonly lastMessageAt?: string;
        readonly lastInboundAt?: string;
        readonly lastOutboundAt?: string;
        readonly hasNewInbound: boolean;
        readonly openThreadUrl: string;
      };
    }
  | { readonly state: "Forbidden" | "Unavailable" };

export interface ITicketCommunicationEvidenceItem {
  readonly threadKey: string;
  readonly messageKey: string;
  readonly attachmentKey?: string;
  readonly label: string;
  readonly occurredAt: string;
  readonly url: string;
}

export interface ITicketCommunicationReadApi {
  getVendorThreadByRmaCaseId(input: {
    readonly rmaCaseId: number;
    readonly ticketId: number;
    readonly actorEmail: string;
  }): Promise<TicketCommunicationThreadAccessResult>;
  listVendorEvidence(input: {
    readonly rmaCaseId: number;
    readonly ticketId: number;
    readonly actorEmail: string;
  }): Promise<readonly ITicketCommunicationEvidenceItem[]>;
}
