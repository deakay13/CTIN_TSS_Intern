import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { TICKET_SLA_EVENT_FIELDS } from "../config/supportSlaSharePointSchema";
import type {
  ITicketSlaEvent,
  ITicketSlaEventRepository,
  TicketSlaEventType,
} from "../models/ITicketSlaLifecycle";

interface ILookupValue { Id: number; Title?: string; }
type ITicketSlaEventItem = Record<string, string | number | ILookupValue | undefined>;

/** Append-only SharePoint event adapter with event-key idempotency. */
export default class TicketSlaEventRepository extends ListRepository implements ITicketSlaEventRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getByTicketSlaId(ticketSlaId: number, ticketId: number): Promise<readonly ITicketSlaEvent[]> {
    const items = await this.getAllItems<ITicketSlaEventItem>(this.listTitle(), {
      select: ["Id", "Title", "TicketSLAId/Id", "TicketSLAId/Title", TICKET_SLA_EVENT_FIELDS.eventType, "Created"],
      expand: ["TicketSLAId"],
      filter: `TicketSLAId/Id eq ${ticketSlaId}`,
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return items.map((item) => this.map(item, ticketId));
  }

  public async append(event: ITicketSlaEvent): Promise<ITicketSlaEvent> {
    if (!event.ticketSlaId) throw new Error("Ticket SLA event requires a persisted TicketSLAId.");
    const escapedKey = event.eventKey.replace(/'/g, "''");
    const existing = await this.getItems<ITicketSlaEventItem>(this.listTitle(), {
      select: ["Id"],
      filter: `Title eq '${escapedKey}'`,
      top: 1,
    });
    if (existing.items.length) return { ...event, id: Number(existing.items[0].Id) };
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), {
      Title: event.eventKey,
      TicketSLAIdId: event.ticketSlaId,
      [TICKET_SLA_EVENT_FIELDS.eventType]: event.type,
    });
    return { ...event, id: created.Id };
  }

  private map(item: ITicketSlaEventItem, ticketId: number): ITicketSlaEvent {
    const lookup = item.TicketSLAId;
    const ticketSlaId = typeof lookup === "object" ? lookup.Id : undefined;
    const ticketCode = typeof lookup === "object" ? lookup.Title : undefined;
    return {
      id: Number(item.Id),
      eventKey: String(item.Title),
      ticketSlaId,
      ticketId,
      ticketCode: ticketCode || String(ticketId),
      projectId: 0,
      type: String(item[TICKET_SLA_EVENT_FIELDS.eventType]) as TicketSlaEventType,
      occurredAt: new Date(String(item.Created)),
      actor: "SharePoint",
      state: "OnTrack",
    };
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE) throw new Error("TSS_TICKET_SLA_EVENTS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE;
  }
}
