import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketActivityQuery } from "../../contracts/ITicketDependencyGateways";
import { toPlainActivityText } from "./sharePointActivityText";

interface IActivityAuthor { EMail?: string; Title?: string; }
interface IActivityRow {
  Id?: number;
  ActivityType?: string;
  Content?: string;
  PreviousValueJson?: string;
  NewValueJson?: string;
  DurationMinutes?: number;
  OccurredAt?: string;
  Author?: IActivityAuthor;
}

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
      durationMinutes?: number;
    }[]
  > {
    if (!ticketId || ticketId <= 0) return [];
    const listTitle = ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE;
    if (!listTitle) throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
    const items = await this.getAllItems<IActivityRow>(listTitle, {
      select: [
        "Id",
        "ActivityType",
        "Content",
        "PreviousValueJson",
        "NewValueJson",
        "DurationMinutes",
        "OccurredAt",
        "Author/EMail",
        "Author/Title",
        "TicketId/Id",
        "Created",
      ],
      expand: ["Author", "TicketId"],
      filter: `TicketIdId eq ${ticketId}`,
      orderBy: [{ field: "OccurredAt", ascending: false }],
      top: Math.min(Math.max(_pageSize, 1), 200),
    });

    return items.map((item) => {
      const rawDate = item.OccurredAt;
      const occurredAt = rawDate ? new Date(rawDate) : undefined;
      if (!occurredAt || Number.isNaN(occurredAt.getTime())) {
        throw new Error(`Ticket activity #${item.Id || "?"} has an invalid OccurredAt.`);
      }
      const actorId = item.Author?.EMail || item.Author?.Title;
      if (!actorId) throw new Error(`Ticket activity #${item.Id || "?"} has no SharePoint Author.`);
      if (!item.ActivityType) throw new Error(`Ticket activity #${item.Id || "?"} has no ActivityType.`);
      return {
        id: item.Id,
        type: item.ActivityType,
        actorId,
        occurredAt,
        content: toPlainActivityText(item.Content),
        durationMinutes: item.DurationMinutes,
        previousValueJson: item.PreviousValueJson,
        newValueJson: item.NewValueJson,
      };
    });
  }
}
