import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketSlaReadGateway } from "../../contracts/ITicketDependencyGateways";

export class SharePointTicketSlaReadGateway
  extends ListRepository
  implements ITicketSlaReadGateway
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async get(ticketId: number): Promise<ITicketReadModel["slaSnapshot"]> {
    if (!ticketId || ticketId <= 0) return undefined;

    try {
      const listTitle = "TSS_TicketSLA";
      const items = await this.getAllItems<any>(listTitle, {
        select: [
          "Id",
          "SlaStatus",
          "ResponseDeadline",
          "ResolutionDeadline",
          "ResponseElapsedMinutes",
          "ResolutionElapsedMinutes",
          "IsResponseBreached",
          "IsResolutionBreached",
        ],
        filter: `TicketId/Id eq ${ticketId} or TicketId eq ${ticketId} or TicketIdId eq ${ticketId}`,
      });

      if (items.length === 0) {
        return {
          state: "OnTrack",
        };
      }

      const item = items[0];
      const isBreached = item.IsResponseBreached || item.IsResolutionBreached;

      return {
        state: isBreached ? "Breached" : (item.SlaStatus === "AtRisk" ? "AtRisk" : "OnTrack"),
        responseDueAt: item.ResponseDeadline ? new Date(item.ResponseDeadline) : undefined,
        resolutionDueAt: item.ResolutionDeadline ? new Date(item.ResolutionDeadline) : undefined,
      };
    } catch {
      return {
        state: "OnTrack",
      };
    }
  }
}
