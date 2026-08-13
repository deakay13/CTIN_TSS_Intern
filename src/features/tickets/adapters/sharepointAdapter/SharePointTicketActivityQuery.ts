import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketActivityQuery } from "../../contracts/ITicketDependencyGateways";
import type { TicketActivityPersistenceState, IWorklogLink } from "../../contracts/ITicketContracts";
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
  LinksJson?: string;
  PersistenceState?: TicketActivityPersistenceState;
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
  ): Promise<readonly import("../../contracts/ITicketDependencyGateways").ITicketActivityRecord[]> {
    if (!ticketId || ticketId <= 0) return [];
    const listTitle = ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE;
    if (!listTitle) throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
    const options = {
      select: [
        "Id",
        "ActivityType",
        "Content",
        "PreviousValueJson",
        "NewValueJson",
        "DurationMinutes",
        "OccurredAt",
        "LinksJson",
        "PersistenceState",
        "Author/EMail",
        "Author/Title",
        "TicketId/Id",
        "Created",
      ],
      expand: ["Author", "TicketId"],
      filter: `TicketIdId eq ${ticketId}`,
      orderBy: [{ field: "OccurredAt", ascending: false }],
      top: Math.min(Math.max(_pageSize, 1), 200),
    };
    const items: IActivityRow[] = [];
    const visited = new Set<string>();
    let nextLink: string | undefined;
    do {
      const page = nextLink
        ? await this.getItemsByUrl<IActivityRow>(nextLink)
        : await this.getItems<IActivityRow>(listTitle, options);
      items.push(...page.items);
      if (page.nextLink) {
        if (visited.has(page.nextLink)) throw new Error("Ticket activity continuation repeated.");
        visited.add(page.nextLink);
      }
      nextLink = page.nextLink;
      if (items.length >= 2000) break;
    } while (nextLink);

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
        links: parseLinks(item.LinksJson),
        persistenceState: item.PersistenceState || "Completed",
        correctionOfActivityId: parseCorrectionActivityId(item.NewValueJson),
        correctionReason: parseCorrectionReason(item.NewValueJson),
      };
    });
  }
}

function parseLinks(value?: string): readonly IWorklogLink[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is { url: string; label?: string } => Boolean(item && typeof item.url === "string"))
      .map((item) => ({ url: item.url, label: typeof item.label === "string" ? item.label : undefined }));
  } catch {
    return [];
  }
}

function parseCorrectionActivityId(value?: string): number | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value) as { correctionOfActivityId?: unknown };
    return typeof parsed.correctionOfActivityId === "number" && parsed.correctionOfActivityId > 0
      ? parsed.correctionOfActivityId
      : undefined;
  } catch {
    return undefined;
  }
}

function parseCorrectionReason(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value) as { correctionReason?: unknown };
    return typeof parsed.correctionReason === "string" ? parsed.correctionReason : undefined;
  } catch {
    return undefined;
  }
}
