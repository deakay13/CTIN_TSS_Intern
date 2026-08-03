import type {
  IIntakeTicketSourceGateway,
  ITicketClosureFormGateway,
  ITicketAccessGateway,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketRoutingGateway,
  ITicketSlaGateway,
  IMasterDataSnapshot,
} from "../../contracts/ITicketDependencyGateways";
import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";

export class MockTicketMasterDataGateway implements ITicketMasterDataGateway {
  public readonly inactiveProjects = new Set<number>();
  public readonly inactiveCustomers = new Set<number>();
  public readonly deviceProjects = new Map<number, number>();
  public async validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId: number;
  }): Promise<IMasterDataSnapshot> {
    if (input.customerId <= 0 || input.projectId <= 0 || input.severityId <= 0) throw new Error("Master data identifiers must be positive.");
    if (this.inactiveCustomers.has(input.customerId) || this.inactiveProjects.has(input.projectId)) throw new Error("Master data is inactive.");
    if (input.deviceId !== undefined && this.deviceProjects.get(input.deviceId) !== input.projectId) throw new Error("Device does not belong to project.");
    return {
      ...input,
      customerCode: `CUS-${input.customerId}`,
      projectCode: `PRJ-${input.projectId}`,
      serialNumber: input.deviceId ? `SN-${input.deviceId}` : undefined,
    };
  }
}

export class MockTicketAccessGateway implements ITicketAccessGateway {
  public readonly deniedUsers = new Set<string>();
  public async canCreate(actor: ITicketActor): Promise<boolean> {
    return actor.userId.trim().length > 0 && !this.deniedUsers.has(actor.userId);
  }

  public async canUpdate(actor: ITicketActor, _ticket: ITicketReadModel): Promise<boolean> {
    return actor.userId.trim().length > 0 && !this.deniedUsers.has(actor.userId) && !actor.roles.includes("Viewer");
  }
}

export class MockTicketRoutingGateway implements ITicketRoutingGateway {
  public async suggestTeam(input: { projectId: number }): Promise<number | undefined> {
    return input.projectId > 0 ? 1 : undefined;
  }
}

export class MockTicketSlaGateway implements ITicketSlaGateway {
  public readonly calls: string[] = [];
  public readonly states = new Map<number, string>();

  public async start(ticket: ITicketReadModel): Promise<void> {
    this.calls.push(`start:${ticket.id}`);
    this.states.set(ticket.id, "OnTrack");
  }

  public async signalMilestone(ticketId: number, milestone: string): Promise<void> {
    this.calls.push(`milestone:${ticketId}:${milestone}`);
  }

  public async pause(ticketId: number, reason: string): Promise<void> {
    this.calls.push(`pause:${ticketId}:${reason}`);
    this.states.set(ticketId, "Paused");
  }

  public async resume(ticketId: number): Promise<void> {
    this.calls.push(`resume:${ticketId}`);
    this.states.set(ticketId, "OnTrack");
  }
}

export class MockTicketNotificationGateway implements ITicketNotificationGateway {
  public readonly events: Array<{ ticketId: number; type: string; actorId: string }> = [];
  public failNext = false;
  public readonly outbox: Array<{ ticketId: number; type: string; actorId: string; status: "Sent" | "Failed" }> = [];

  public async notify(event: { ticketId: number; type: string; actorId: string }): Promise<void> {
    if (this.failNext) { this.failNext = false; this.outbox.push({ ...event, status: "Failed" }); throw new Error("Mock notification transport failed."); }
    this.events.push(event);
    this.outbox.push({ ...event, status: "Sent" });
  }
}

export class MockTicketClosureFormGateway implements ITicketClosureFormGateway {
  public readonly submitted = new Map<number, number>();
  public async validate(ticketId: number, responseId?: number): Promise<{ valid: boolean; responseId?: number }> {
    if (ticketId > 0 && responseId && responseId > 0) this.submitted.set(ticketId, responseId);
    return { valid: ticketId > 0 && !!responseId && responseId > 0, responseId };
  }
}

export class MockIntakeTicketSourceGateway implements IIntakeTicketSourceGateway {
  public readonly statuses = new Map<string, string>();
  public async isConfirmed(sourceId: string): Promise<boolean> { return sourceId === "Manual" || sourceId === "Portal" || this.statuses.get(sourceId) === "Confirmed"; }
  public confirm(sourceId: string): void { this.statuses.set(sourceId, "Confirmed"); }
}

