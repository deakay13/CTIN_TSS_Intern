import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketActivityQuery } from "../../contracts/ITicketDependencyGateways";

export class SharePointTicketActivityQuery
  extends ListRepository
  implements ITicketActivityQuery
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async list(
    ticketId: number,
    _page = 1,
    _pageSize = 50,
  ): Promise<
    readonly {
      id?: number;
      type: string;
      actorId: string;
      occurredAt: Date;
      content?: string;
    }[]
  > {
    if (!ticketId || ticketId <= 0) return [];

    try {
      const listTitle = ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE || "TSS_TicketActivities";
      const items = await this.getAllItems<any>(listTitle, {
        select: [
          "Id",
          "ActivityType",
          "OccurredAt",
          "ActorEmail",
          "NewValueJson",
          "TicketId/Id",
          "TicketIdId",
          "Created",
        ],
        expand: ["TicketId"],
        filter: `TicketId/Id eq ${ticketId} or TicketId eq ${ticketId} or TicketIdId eq ${ticketId}`,
        orderBy: [{ field: "OccurredAt", ascending: false }],
      });

      return items.map((item) => {
        let content = "";
        if (item.NewValueJson) {
          try {
            const parsed = JSON.parse(item.NewValueJson);
            content = typeof parsed === "string" ? parsed : JSON.stringify(parsed);
          } catch {
            content = String(item.NewValueJson);
          }
        }

        const actorEmail = item.ActorEmail || "system@ctin.vn";
        const rawDate = item.OccurredAt || item.Created;
        const occurredAt = rawDate ? new Date(rawDate) : new Date();

        return {
          id: item.Id,
          type: item.ActivityType || "StatusChanged",
          actorId: actorEmail,
          occurredAt: isNaN(occurredAt.getTime()) ? new Date() : occurredAt,
          content,
        };
      });
    } catch {
      return [];
    }
  }
}
