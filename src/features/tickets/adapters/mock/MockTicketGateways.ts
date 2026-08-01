import type {
  ITicketAccessGateway,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketRoutingGateway,
  ITicketSlaGateway,
  IMasterDataSnapshot,
} from "../../contracts/ITicketDependencyGateways";
import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";

export class MockTicketMasterDataGateway implements ITicketMasterDataGateway {
  public async validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId: number;
  }): Promise<IMasterDataSnapshot> {
    return {
      ...input,
      customerCode: `CUS-${input.customerId}`,
      projectCode: `PRJ-${input.projectId}`,
      serialNumber: input.deviceId ? `SN-${input.deviceId}` : undefined,
    };
  }
}

export class MockTicketAccessGateway implements ITicketAccessGateway {
  public async canCreate(actor: ITicketActor): Promise<boolean> {
    return actor.userId.trim().length > 0;
  }

  public async canUpdate(actor: ITicketActor, _ticket: ITicketReadModel): Promise<boolean> {
    return actor.userId.trim().length > 0;
  }
}

export class MockTicketRoutingGateway implements ITicketRoutingGateway {
  public async suggestTeam(input: { projectId: number }): Promise<number | undefined> {
    return input.projectId > 0 ? 1 : undefined;
  }
}

export class MockTicketSlaGateway implements ITicketSlaGateway {
  public readonly calls: string[] = [];

  public async start(ticket: ITicketReadModel): Promise<void> {
    this.calls.push(`start:${ticket.id}`);
  }

  public async signalMilestone(ticketId: number, milestone: string): Promise<void> {
    this.calls.push(`milestone:${ticketId}:${milestone}`);
  }

  public async pause(ticketId: number, reason: string): Promise<void> {
    this.calls.push(`pause:${ticketId}:${reason}`);
  }

  public async resume(ticketId: number): Promise<void> {
    this.calls.push(`resume:${ticketId}`);
  }
}

export class MockTicketNotificationGateway implements ITicketNotificationGateway {
  public readonly events: Array<{ ticketId: number; type: string; actorId: string }> = [];

  public async notify(event: { ticketId: number; type: string; actorId: string }): Promise<void> {
    this.events.push(event);
  }
}

