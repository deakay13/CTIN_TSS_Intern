import type {
  ICommunicationAttachmentReference,
  IApprovedCommunicationMailbox,
  ICommunicationMailboxReadiness,
  ICommunicationMessagePage,
  ICommunicationMessagePageInput,
  ICommunicationUploadInput,
  ICreateCommunicationMessageRecord,
  ICreateCommunicationThreadRecord,
  ISendTicketCommunicationCommand,
  ITicketCommunicationCommandEnvelope,
  ITicketCommunicationMessage,
  ITicketCommunicationSendResult,
  ITicketCommunicationThread,
  ITicketCommunicationTicketSnapshot,
  ITicketCommunicationTransportResult,
  IUpdateCommunicationArchiveRecord,
  IUpdateCommunicationDeliveryRecord,
  IUpdateCommunicationThreadRecord,
  IVendorCommunicationProfile,
  TicketCommunicationActionCode,
} from "./TicketCommunicationContracts";

export interface ITicketCommunicationThreadRepository {
  getById(id: number): Promise<ITicketCommunicationThread | undefined>;
  getByThreadKey(threadKey: string): Promise<ITicketCommunicationThread | undefined>;
  getCustomerByTicketId(ticketId: number): Promise<ITicketCommunicationThread | undefined>;
  listByTicketId(ticketId: number): Promise<readonly ITicketCommunicationThread[]>;
  getVendorByRmaCaseId(rmaCaseId: number, ticketId: number): Promise<ITicketCommunicationThread | undefined>;
  create(input: ICreateCommunicationThreadRecord): Promise<ITicketCommunicationThread>;
  update(input: IUpdateCommunicationThreadRecord): Promise<ITicketCommunicationThread>;
}

export interface ITicketCommunicationMessageRepository {
  getByMessageKey(messageKey: string): Promise<ITicketCommunicationMessage | undefined>;
  getByIdempotencyKey(idempotencyKey: string): Promise<ITicketCommunicationMessage | undefined>;
  findByInternetMessageId(internetMessageId: string): Promise<ITicketCommunicationMessage | undefined>;
  listByThreadId(input: ICommunicationMessagePageInput): Promise<ICommunicationMessagePage>;
  create(input: ICreateCommunicationMessageRecord): Promise<ITicketCommunicationMessage>;
  updateDelivery(input: IUpdateCommunicationDeliveryRecord): Promise<ITicketCommunicationMessage>;
  updateArchive(input: IUpdateCommunicationArchiveRecord): Promise<ITicketCommunicationMessage>;
}

export interface IVendorCommunicationProfileRepository {
  getById(id: number): Promise<IVendorCommunicationProfile | undefined>;
  listActiveByVendorId(vendorId: number): Promise<readonly IVendorCommunicationProfile[]>;
  save(input: Omit<IVendorCommunicationProfile, "id" | "version"> & { readonly id?: number; readonly expectedVersion?: string }): Promise<IVendorCommunicationProfile>;
}

export interface IVendorCommunicationMailboxReadinessPort {
  listApprovedMailboxes(): Promise<readonly IApprovedCommunicationMailbox[]>;
  getReadiness(senderMailbox: string): Promise<ICommunicationMailboxReadiness>;
}

export interface ICommunicationArchiveWriteResult {
  readonly originalEmlUrl?: string;
  readonly bodyContentUrl: string;
  readonly attachments: readonly ICommunicationAttachmentReference[];
  readonly warning?: string;
}

export interface ITicketCommunicationArchivePort {
  archiveOutbound(input: {
    readonly ticketCode: string;
    readonly threadKey: string;
    readonly messageKey: string;
    readonly bodyHtml: string;
    readonly attachments: readonly ICommunicationUploadInput[];
  }): Promise<ICommunicationArchiveWriteResult>;
  resolveAuthorizedUrl(input: {
    readonly url: string;
    readonly actorEmail: string;
    readonly ticketId: number;
    readonly ticketCode: string;
    readonly threadKey: string;
    readonly messageKey: string;
  }): Promise<string | undefined>;
}

export interface ITicketCommunicationTicketPort {
  getTicket(ticketId: number, actorEmail: string): Promise<ITicketCommunicationTicketSnapshot | undefined>;
  appendCommunicationActivity(input: {
    readonly ticketId: number;
    readonly actorEmail: string;
    readonly occurredAt: string;
    readonly summary: string;
    readonly threadKey: string;
    readonly messageKey: string;
    readonly idempotencyKey: string;
  }): Promise<void>;
}

export interface IRmaCommunicationLinkPort {
  validateLink(input: { readonly rmaCaseId: number; readonly ticketId: number; readonly actorEmail: string }): Promise<boolean>;
}

export interface ITicketCommunicationAuthorizationPort {
  can(input: {
    readonly actorEmail: string;
    readonly action: TicketCommunicationActionCode;
    readonly ticket: ITicketCommunicationTicketSnapshot;
  }): Promise<boolean>;
}

export interface ITicketCommunicationNotificationPort {
  enqueueOutbound(input: {
    readonly messageKey: string;
    readonly ticketId: number;
    readonly senderMailbox: string;
    readonly profileId?: number;
    readonly to: readonly string[];
    readonly cc: readonly string[];
    readonly correlationId: string;
  }): Promise<{ readonly id: number; readonly created: boolean }>;
}

export interface ITicketCommunicationCommandTransport {
  send(command: ITicketCommunicationCommandEnvelope): Promise<ITicketCommunicationTransportResult>;
}

export interface ITicketCommunicationMessageService {
  send(command: ISendTicketCommunicationCommand): Promise<ITicketCommunicationSendResult>;
  retry(command: Pick<ISendTicketCommunicationCommand, "threadId" | "actorEmail" | "operationKey"> & { readonly messageKey: string }): Promise<ITicketCommunicationSendResult>;
}
