import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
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
    if (!actor) return false;
    if (!actor.userId && !actor.email && (!actor.roles || actor.roles.length === 0)) {
      return false;
    }
    return true;
  }

  public async canUpdate(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean> {
    if (!actor || !ticket || ticket.status === "Closed" || ticket.status === "Cancelled") {
      return false;
    }
    return true;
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
    const customerList = ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers";
    const projectList = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
    const deviceList = ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices";

    let customer: any = undefined;
    try {
      customer = await this.getItemById<any>(customerList, input.customerId);
    } catch {
      customer = undefined;
    }

    let project: any = undefined;
    try {
      project = await this.getItemById<any>(projectList, input.projectId);
    } catch {
      project = undefined;
    }

    let device: any = undefined;

    if (input.deviceId) {
      try {
        device = await this.getItemById<any>(deviceList, input.deviceId);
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
        select: ["Id", "TeamId", "TeamIdId", "ProjectId", "ProjectIdId", "SeverityId", "SeverityIdId"],
        filter: `ProjectId eq ${input.projectId} or ProjectIdId eq ${input.projectId}`,
      });
      if (items.length > 0) {
        const matchSeverity = items.find(
          (item) => (item.SeverityId ?? item.SeverityIdId) === input.severityId
        );
        const bestItem = matchSeverity || items[0];
        const teamId = bestItem.TeamIdId ?? bestItem.TeamId ?? bestItem.Id;
        return typeof teamId === "number" ? teamId : Number(teamId) || undefined;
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

  public async start(ticket: ITicketReadModel): Promise<ITicketReadModel["slaSnapshot"] | void> {
    return ticket.slaSnapshot;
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
