import type { ITicketActor, ITicketReadModel } from "./ITicketContracts";

export interface IMasterDataSnapshot {
  readonly customerId: number;
  readonly projectId: number;
  readonly deviceId?: number;
  readonly customerCode?: string;
  readonly projectCode?: string;
  readonly serialNumber?: string;
}

export interface ITicketMasterDataGateway {
  validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId: number;
  }): Promise<IMasterDataSnapshot>;
}

export interface ITicketAccessGateway {
  canCreate(actor: ITicketActor): Promise<boolean>;
  canUpdate(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean>;
}

export interface ITicketRoutingGateway {
  suggestTeam(input: { projectId: number; severityId: number; ticketType?: string }): Promise<number | undefined>;
}

export interface ITicketSlaGateway {
  start(ticket: ITicketReadModel): Promise<void>;
  signalMilestone(ticketId: number, milestone: string, occurredAt: Date): Promise<void>;
  pause(ticketId: number, reason: string, occurredAt: Date): Promise<void>;
  resume(ticketId: number, occurredAt: Date): Promise<void>;
}

export interface ITicketClosureFormGateway {
  validate(ticketId: number, responseId?: number): Promise<{ valid: boolean; responseId?: number }>;
}

export interface IIntakeTicketSourceGateway {
  isConfirmed(sourceId: string): Promise<boolean>;
}

export interface ITicketNotificationGateway {
  notify(event: { ticketId: number; type: string; actorId: string }): Promise<void>;
}

