import type {
  IOpenVendorThreadCommand,
  ISendTicketCommunicationCommand,
  ITicketCommunicationMessage,
  ITicketCommunicationSendResult,
  ITicketCommunicationThread,
  IVendorCommunicationProfile,
} from "./TicketCommunicationContracts";

export interface ITicketCommunicationOverview {
  readonly state: "Available" | "Forbidden" | "Unavailable";
  readonly customerThread?: ITicketCommunicationThread;
  readonly vendorThreads: readonly ITicketCommunicationThread[];
  readonly vendorProfiles: readonly IVendorCommunicationProfile[];
  readonly canOpenCustomer: boolean;
  readonly canOpenVendor: boolean;
  readonly canSendCustomer: boolean;
  readonly canSendVendor: boolean;
  readonly reason?: string;
}

export interface ITicketCommunicationUiRuntime {
  readonly actorEmail: string;
  loadOverview(ticketId: number): Promise<ITicketCommunicationOverview>;
  loadMessages(input: { readonly ticketId: number; readonly threadId: number }): Promise<readonly ITicketCommunicationMessage[]>;
  openCustomer(ticketId: number, operationKey: string): Promise<ITicketCommunicationThread>;
  openVendor(command: Omit<IOpenVendorThreadCommand, "actorEmail">): Promise<ITicketCommunicationThread>;
  send(command: Omit<ISendTicketCommunicationCommand, "actorEmail">): Promise<ITicketCommunicationSendResult>;
  retry(input: { readonly threadId: number; readonly messageKey: string }): Promise<ITicketCommunicationSendResult>;
  markRead(input: { readonly threadId: number; readonly expectedVersion: string }): Promise<ITicketCommunicationThread>;
}
