import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";
import type {
  IMasterDataSnapshot,
  ITicketAccessGateway,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketRoutingGateway,
  ITicketSlaGateway,
} from "../../contracts/ITicketDependencyGateways";

export class SharePointTicketAccessGateway implements ITicketAccessGateway {
  public async canCreate(actor: ITicketActor): Promise<boolean> {
    if (!actor || !actor.roles || actor.roles.length === 0) return false;
    return actor.roles.some((r) => ["Agent", "Manager", "Admin", "Customer", "User"].includes(r));
  }

  public async canUpdate(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean> {
    if (!actor || !ticket || ticket.status === "Closed" || ticket.status === "Cancelled") {
      return false;
    }
    return actor.roles.some((r) => ["Agent", "Manager", "Admin"].includes(r));
  }
}

export class SharePointTicketMasterDataGateway
  extends ListRepository
  implements ITicketMasterDataGateway
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId: number;
    priority: string;
    ticketType: string;
  }): Promise<IMasterDataSnapshot> {
    let customer: any = undefined;
    try {
      customer = await this.getItemById<any>("TSS_Customers", input.customerId);
    } catch {
      customer = undefined;
    }

    let project: any = undefined;
    try {
      project = await this.getItemById<any>("TSS_Projects", input.projectId);
    } catch {
      project = undefined;
    }

    let device: any = undefined;

    if (input.deviceId) {
      try {
        device = await this.getItemById<any>("TSS_Devices", input.deviceId);
      } catch {
        device = undefined;
      }
    }

    return {
      customerId: input.customerId,
      projectId: input.projectId,
      deviceId: input.deviceId,
      customerCode: customer?.CustomerCode || customer?.Title,
      customerName: customer?.CustomerName || customer?.Title,
      projectCode: project?.ProjectCode || project?.Title,
      projectName: project?.ProjectName || project?.Title,
      deviceCode: device?.DeviceCode || device?.Title,
      serialNumber: device?.SerialNumberNormalized || device?.SerialNumber,
    };
  }
}

export class SharePointTicketRoutingGateway
  extends ListRepository
  implements ITicketRoutingGateway
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async suggestTeam(input: {
    projectId: number;
    severityId: number;
    ticketType?: string;
  }): Promise<number | undefined> {
    try {
      const items = await this.getAllItems<any>("TSS_TeamScopes", {
        select: ["Id", "TeamId", "ProjectId", "SeverityId"],
        filter: `ProjectId eq ${input.projectId}`,
      });
      if (items.length > 0) {
        return items[0].TeamId;
      }
      return undefined;
    } catch {
      return undefined;
    }
  }
}

export class SharePointTicketSlaGateway
  extends ListRepository
  implements ITicketSlaGateway
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async start(_ticket: ITicketReadModel): Promise<void> {
    // SlaClockService handles internal SLA schedule calculation
  }

  public async signalMilestone(_ticketId: number, _milestone: string, _occurredAt: Date): Promise<void> {
    // SlaClockService signals SLA events
  }

  public async pause(_ticketId: number, _reason: string, _occurredAt: Date): Promise<void> {
    // Pause SLA logic
  }

  public async resume(_ticketId: number, _occurredAt: Date): Promise<void> {
    // Resume SLA logic
  }
}

export class SharePointTicketNotificationGateway
  extends ListRepository
  implements ITicketNotificationGateway
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async notify(event: { ticketId: number; type: string; actorId: string }): Promise<void> {
    try {
      await this.addItem("TSS_NotificationLogs", {
        TicketId: event.ticketId,
        NotificationType: event.type,
        ActorId: event.actorId,
        Status: "Pending",
        Channel: "Email",
      });
    } catch {
      // Notification errors do not break primary ticket command
    }
  }
}
