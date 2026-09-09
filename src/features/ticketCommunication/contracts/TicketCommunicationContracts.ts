import {
  COMMUNICATION_ADDRESS_SOURCES,
  TICKET_COMMUNICATION_ACTION_CODES,
  TICKET_COMMUNICATION_ARCHIVE_STATUSES,
  TICKET_COMMUNICATION_AUDIENCES,
  TICKET_COMMUNICATION_CONTRACT_VERSION,
  TICKET_COMMUNICATION_DELIVERY_STATUSES,
  TICKET_COMMUNICATION_DIRECTIONS,
  TICKET_COMMUNICATION_ERROR_CODES,
  TICKET_COMMUNICATION_THREAD_STATUSES,
} from "../constants";

export {
  COMMUNICATION_ADDRESS_SOURCES,
  TICKET_COMMUNICATION_ACTION_CODES,
  TICKET_COMMUNICATION_ARCHIVE_STATUSES,
  TICKET_COMMUNICATION_AUDIENCES,
  TICKET_COMMUNICATION_CONTRACT_VERSION,
  TICKET_COMMUNICATION_DELIVERY_STATUSES,
  TICKET_COMMUNICATION_DIRECTIONS,
  TICKET_COMMUNICATION_ERROR_CODES,
  TICKET_COMMUNICATION_THREAD_STATUSES,
} from "../constants";

export type TicketCommunicationAudience = typeof TICKET_COMMUNICATION_AUDIENCES[number];
export type TicketCommunicationDirection = typeof TICKET_COMMUNICATION_DIRECTIONS[number];
export type TicketCommunicationThreadStatus = typeof TICKET_COMMUNICATION_THREAD_STATUSES[number];
export type TicketCommunicationDeliveryStatus = typeof TICKET_COMMUNICATION_DELIVERY_STATUSES[number];
export type TicketCommunicationArchiveStatus = typeof TICKET_COMMUNICATION_ARCHIVE_STATUSES[number];
export type CommunicationAddressSource = typeof COMMUNICATION_ADDRESS_SOURCES[number];

export type TicketCommunicationActionCode =
  typeof TICKET_COMMUNICATION_ACTION_CODES[keyof typeof TICKET_COMMUNICATION_ACTION_CODES];

export type TicketCommunicationErrorCode = typeof TICKET_COMMUNICATION_ERROR_CODES[number];

export class TicketCommunicationError extends Error {
  public constructor(
    public readonly code: TicketCommunicationErrorCode,
    message: string,
  ) {
    super(message);
    Object.setPrototypeOf(this, TicketCommunicationError.prototype);
    this.name = "TicketCommunicationError";
  }
}

export interface ICommunicationAddress {
  readonly address: string;
  readonly displayName?: string;
  readonly source: CommunicationAddressSource;
}

export interface ICommunicationAttachmentReference {
  readonly attachmentKey: string;
  readonly fileName: string;
  readonly contentType?: string;
  readonly size: number;
  readonly url?: string;
  readonly archiveStatus: TicketCommunicationArchiveStatus;
  readonly lastError?: string;
}

export interface ICommunicationUploadInput {
  readonly attachmentKey: string;
  readonly fileName: string;
  readonly contentType?: string;
  readonly size: number;
  readonly content: Blob | ArrayBuffer;
}

interface ICommunicationThreadBase {
  readonly id: number;
  readonly version: string;
  readonly threadKey: string;
  readonly ticketId: number;
  readonly senderMailbox: string;
  readonly externalConversationId?: string;
  readonly vendorSrNumber?: string;
  readonly status: TicketCommunicationThreadStatus;
  readonly lastMessageAt?: string;
  readonly lastInboundAt?: string;
  readonly lastOutboundAt?: string;
  readonly hasNewInbound: boolean;
  readonly idempotencyKey: string;
}

export interface ICustomerCommunicationThread extends ICommunicationThreadBase {
  readonly audience: "Customer";
  readonly vendorId?: never;
  readonly mailboxProfileId?: never;
  readonly rmaCaseId?: never;
}

export interface IVendorCommunicationThread extends ICommunicationThreadBase {
  readonly audience: "Vendor";
  readonly vendorId: number;
  readonly mailboxProfileId: number;
  readonly rmaCaseId?: number;
}

export type ITicketCommunicationThread = ICustomerCommunicationThread | IVendorCommunicationThread;

export interface ITicketCommunicationMessage {
  readonly id: number;
  readonly version: string;
  readonly messageKey: string;
  readonly threadId: number;
  readonly threadKey: string;
  readonly ticketId: number;
  readonly direction: TicketCommunicationDirection;
  readonly fromAddress: string;
  readonly to: readonly ICommunicationAddress[];
  readonly cc: readonly ICommunicationAddress[];
  readonly replyTo: readonly ICommunicationAddress[];
  readonly subject: string;
  readonly bodyPreview: string;
  readonly originalEmlUrl?: string;
  readonly bodyContentUrl?: string;
  readonly attachments: readonly ICommunicationAttachmentReference[];
  readonly archiveStatus: TicketCommunicationArchiveStatus;
  readonly archiveRetryCount: number;
  readonly archiveLastError?: string;
  readonly deliveryStatus: TicketCommunicationDeliveryStatus;
  readonly notificationLogId?: number;
  readonly internetMessageId?: string;
  readonly graphImmutableId?: string;
  readonly currentProviderMessageId?: string;
  readonly inReplyTo?: string;
  readonly references: readonly string[];
  readonly sentAt?: string;
  readonly receivedAt?: string;
  readonly actorEmail?: string;
  readonly occurredAt: string;
  readonly correlationId: string;
  readonly idempotencyKey: string;
}

export type CommunicationProfileScopeType = "Global" | "Region" | "Project" | "Service";

export interface IVendorCommunicationProfile {
  readonly id: number;
  readonly version: string;
  readonly profileKey: string;
  readonly profileName: string;
  readonly vendorId: number;
  readonly to: readonly ICommunicationAddress[];
  readonly cc: readonly ICommunicationAddress[];
  readonly senderMailbox: string;
  readonly replyTo: readonly ICommunicationAddress[];
  readonly scopeType: CommunicationProfileScopeType;
  readonly scopeKey?: string;
  readonly templateKey?: string;
  readonly priority: number;
  readonly isActive: boolean;
  readonly effectiveFrom?: string;
  readonly effectiveTo?: string;
}

export interface IApprovedCommunicationMailbox {
  readonly address: string;
  readonly label: string;
}

export interface ICommunicationMailboxReadiness {
  readonly approved: boolean;
  readonly listenerHealthy: boolean;
  readonly sendPermissionVerified: boolean;
}

export interface IVendorCommunicationProfileSaveResult {
  readonly profile: IVendorCommunicationProfile;
  readonly readiness: {
    readonly ready: boolean;
    readonly reasons: readonly string[];
  };
}

export interface ITicketCommunicationTicketSnapshot {
  readonly ticketId: number;
  readonly ticketCode: string;
  readonly requesterName?: string;
  readonly requesterEmail?: string;
  readonly customerId?: number;
  readonly customerKey?: string;
  readonly customerDomains?: readonly string[];
  readonly projectId?: number;
  readonly projectKey?: string;
  readonly deviceId?: number;
  readonly vendorId?: number;
  readonly regionKey?: string;
  readonly serviceKey?: string;
  readonly assignedTeamKey?: string;
  readonly ownerEmail?: string;
  readonly participantEmails?: readonly string[];
}

export interface ICreateCommunicationThreadRecord {
  readonly threadKey: string;
  readonly ticketId: number;
  readonly audience: TicketCommunicationAudience;
  readonly vendorId?: number;
  readonly mailboxProfileId?: number;
  readonly senderMailbox: string;
  readonly rmaCaseId?: number;
  readonly vendorSrNumber?: string;
  readonly status: TicketCommunicationThreadStatus;
  readonly idempotencyKey: string;
}

export interface IUpdateCommunicationThreadRecord {
  readonly id: number;
  readonly expectedVersion: string;
  readonly status?: TicketCommunicationThreadStatus;
  readonly externalConversationId?: string;
  readonly rmaCaseId?: number;
  readonly vendorSrNumber?: string;
  readonly lastMessageAt?: string;
  readonly lastInboundAt?: string;
  readonly lastOutboundAt?: string;
  readonly hasNewInbound?: boolean;
}

export interface ICreateCommunicationMessageRecord {
  readonly messageKey: string;
  readonly threadId: number;
  readonly ticketId: number;
  readonly direction: TicketCommunicationDirection;
  readonly fromAddress: string;
  readonly to: readonly ICommunicationAddress[];
  readonly cc: readonly ICommunicationAddress[];
  readonly replyTo: readonly ICommunicationAddress[];
  readonly subject: string;
  readonly bodyPreview: string;
  readonly archiveStatus: TicketCommunicationArchiveStatus;
  readonly deliveryStatus: TicketCommunicationDeliveryStatus;
  readonly internetMessageId?: string;
  readonly graphImmutableId?: string;
  readonly currentProviderMessageId?: string;
  readonly inReplyTo?: string;
  readonly references: readonly string[];
  readonly occurredAt: string;
  readonly actorEmail?: string;
  readonly correlationId: string;
  readonly idempotencyKey: string;
}

export interface IUpdateCommunicationDeliveryRecord {
  readonly id: number;
  readonly expectedVersion: string;
  readonly deliveryStatus: TicketCommunicationDeliveryStatus;
  readonly notificationLogId?: number;
  readonly internetMessageId?: string;
  readonly graphImmutableId?: string;
  readonly currentProviderMessageId?: string;
  readonly sentAt?: string;
}

export interface IUpdateCommunicationArchiveRecord {
  readonly id: number;
  readonly expectedVersion: string;
  readonly archiveStatus: TicketCommunicationArchiveStatus;
  readonly originalEmlUrl?: string;
  readonly bodyContentUrl?: string;
  readonly attachments: readonly ICommunicationAttachmentReference[];
  readonly archiveRetryCount: number;
  readonly archiveLastError?: string;
}

export interface ICommunicationMessagePageInput {
  readonly threadId: number;
  readonly pageSize?: number;
  readonly continuationToken?: string;
}

export interface ICommunicationMessagePage {
  readonly items: readonly ITicketCommunicationMessage[];
  readonly continuationToken?: string;
}

export interface IOpenCustomerThreadCommand {
  readonly ticketId: number;
  readonly actorEmail: string;
  readonly operationKey: string;
}

export interface IOpenVendorThreadCommand {
  readonly ticketId: number;
  readonly vendorId: number;
  readonly mailboxProfileId: number;
  readonly actorEmail: string;
  readonly operationKey: string;
  readonly initialVendorSrNumber?: string;
}

export interface ILinkVendorThreadToRmaCommand {
  readonly threadId: number;
  readonly rmaCaseId: number;
  readonly confirmedVendorSrNumber?: string;
  readonly actorEmail: string;
  readonly expectedVersion: string;
  readonly operationKey: string;
}

export interface ISendTicketCommunicationCommand {
  readonly threadId: number;
  readonly expectedThreadVersion: string;
  readonly actorEmail: string;
  readonly operationKey: string;
  readonly templateKey?: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly subject: string;
  readonly bodyHtml: string;
  readonly attachments: readonly ICommunicationUploadInput[];
}

export interface ITicketCommunicationSendResult {
  readonly messageKey: string;
  readonly deliveryStatus: "Pending" | "Sent" | "Failed";
  readonly warning?: string;
}

export interface ITicketCommunicationCommandEnvelope {
  readonly contractVersion: typeof TICKET_COMMUNICATION_CONTRACT_VERSION;
  readonly operation: "SendOutbound" | "RetryOutbound" | "ReconcileOutbound";
  readonly idempotencyKey: string;
  readonly messageKey: string;
  readonly threadKey: string;
  readonly audience: TicketCommunicationAudience;
  readonly senderProfileId?: number;
  readonly correlationId: string;
}

export interface ITicketCommunicationIngestEnvelope {
  readonly contractVersion: typeof TICKET_COMMUNICATION_CONTRACT_VERSION;
  readonly operation: "IngestInbound";
  readonly idempotencyKey: string;
  readonly mailboxAddress: string;
  readonly internetMessageId: string;
  readonly graphImmutableId: string;
  readonly currentProviderMessageId?: string;
  readonly fromAddress: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly replyTo: readonly string[];
  readonly subject: string;
  readonly bodyPreview: string;
  readonly inReplyTo?: string;
  readonly references: readonly string[];
  readonly receivedAt: string;
  readonly originalEmlUrl?: string;
  readonly bodyContentUrl?: string;
  readonly attachments: readonly ICommunicationAttachmentReference[];
  readonly correlationId: string;
}

export interface ITicketCommunicationTransportResult {
  readonly contractVersion: typeof TICKET_COMMUNICATION_CONTRACT_VERSION;
  readonly idempotencyKey: string;
  readonly outcome: "Accepted" | "Sent" | "Received" | "Failed" | "NeedsReview";
  readonly messageKey?: string;
  readonly deliveryStatus?: TicketCommunicationDeliveryStatus;
  readonly safeErrorCode?: TicketCommunicationErrorCode;
  readonly correlationId: string;
}
