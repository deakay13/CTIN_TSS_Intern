import type {
  IApprovedCommunicationMailbox,
  IOpenVendorThreadCommand,
  ISendTicketCommunicationCommand,
  ITicketCommunicationMessage,
  ITicketCommunicationSendResult,
  ITicketCommunicationThread,
  ITicketCommunicationTicketSnapshot,
  IVendorCommunicationProfile,
  IVendorCommunicationProfileSaveResult,
} from "./TicketCommunicationContracts";

export interface IVendorCommunicationProfileUiService {
  listApprovedMailboxes(input: {
    readonly actorEmail: string;
    readonly ticketScope: ITicketCommunicationTicketSnapshot;
  }): Promise<readonly IApprovedCommunicationMailbox[]>;
  save(input: {
    readonly actorEmail: string;
    readonly ticketScope: ITicketCommunicationTicketSnapshot;
    readonly profile: Omit<IVendorCommunicationProfile, "id" | "version"> & {
      readonly id?: number;
      readonly expectedVersion?: string;
    };
  }): Promise<IVendorCommunicationProfileSaveResult>;
}

export interface ITicketCommunicationOverview {
  readonly state: "Available" | "Forbidden" | "Unavailable";
  readonly customerThread?: ITicketCommunicationThread;
  readonly vendorThreads: readonly ITicketCommunicationThread[];
  readonly vendorProfiles: readonly IVendorCommunicationProfile[];
  readonly canOpenCustomer: boolean;
  readonly canOpenVendor: boolean;
  readonly canSendCustomer: boolean;
  readonly canSendVendor: boolean;
  readonly canReconcileMessages: boolean;
  readonly canConfigureProfile?: boolean;
  readonly ticketScope?: ITicketCommunicationTicketSnapshot;
  readonly reason?: string;
}

export interface ITicketCommunicationUiRuntime {
  readonly actorEmail: string;
  readonly profileService?: IVendorCommunicationProfileUiService;
  loadOverview(ticketId: number): Promise<ITicketCommunicationOverview>;
  loadMessages(input: { readonly ticketId: number; readonly threadId: number }): Promise<readonly ITicketCommunicationMessage[]>;
  openCustomer(ticketId: number, operationKey: string): Promise<ITicketCommunicationThread>;
  openVendor(command: Omit<IOpenVendorThreadCommand, "actorEmail">): Promise<ITicketCommunicationThread>;
  send(command: Omit<ISendTicketCommunicationCommand, "actorEmail">): Promise<ITicketCommunicationSendResult>;
  retry(input: { readonly threadId: number; readonly messageKey: string }): Promise<ITicketCommunicationSendResult>;
  reconcile(input: { readonly threadId: number; readonly messageKey: string }): Promise<ITicketCommunicationSendResult>;
  markRead(input: { readonly threadId: number; readonly expectedVersion: string }): Promise<ITicketCommunicationThread>;
}
