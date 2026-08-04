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
    this.ensurePositiveId(ticketSlaId, "TicketSLAId");
    this.ensurePositiveId(ticketId, "TicketId");
    const lookupField = TICKET_SLA_EVENT_FIELDS.ticketSlaLookup;
    const items = await this.getAllItems<ITicketSlaEventItem>(this.listTitle(), {
      select: [
        "Id",
        "Title",
        `${lookupField}/Id`,
        `${lookupField}/Title`,
        `${TICKET_SLA_EVENT_FIELDS.ticketLookup}/Id`,
        TICKET_SLA_EVENT_FIELDS.occurredAt,
        "Author/Title",
        TICKET_SLA_EVENT_FIELDS.eventType,
        "Created",
      ],
      expand: [lookupField, "Author"],
      filter: `${lookupField}Id eq ${ticketSlaId}`,
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return items.map((item) => this.map(item, ticketId));
  }

  public async append(event: ITicketSlaEvent): Promise<ITicketSlaEvent> {
    this.ensurePositiveId(event.ticketSlaId, "TicketSLAId");
    const escapedKey = event.eventKey.replace(/'/g, "''");
    const existing = await this.getItems<ITicketSlaEventItem>(this.listTitle(), {
      select: ["Id"],
      filter: `${TICKET_SLA_EVENT_FIELDS.idempotencyKey} eq '${escapedKey}'`,
      top: 1,
    });
    if (existing.items.length) return { ...event, id: Number(existing.items[0].Id) };
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), {
      Title: event.eventKey,
      [`${TICKET_SLA_EVENT_FIELDS.ticketSlaLookup}Id`]: event.ticketSlaId,
      [`${TICKET_SLA_EVENT_FIELDS.ticketLookup}Id`]: event.ticketId,
      [TICKET_SLA_EVENT_FIELDS.eventType]: this.toSharePointType(event.type),
      [TICKET_SLA_EVENT_FIELDS.occurredAt]: event.occurredAt.toISOString(),
      [TICKET_SLA_EVENT_FIELDS.idempotencyKey]: event.eventKey,
      [TICKET_SLA_EVENT_FIELDS.newValueJson]: JSON.stringify({ type: event.type, state: event.state, detail: event.detail, actor: event.actor }),
    });
    return { ...event, id: created.Id };
  }

  private map(item: ITicketSlaEventItem, ticketId: number): ITicketSlaEvent {
    const lookup = item[TICKET_SLA_EVENT_FIELDS.ticketSlaLookup];
    const ticketSlaId = typeof lookup === "object" ? lookup.Id : undefined;
    const ticketCode = typeof lookup === "object" ? lookup.Title : undefined;
    const author = item.Author;
    return {
      id: Number(item.Id),
      eventKey: String(item.Title),
      ticketSlaId,
      ticketId,
      ticketCode: ticketCode || String(ticketId),
      projectId: 0,
      type: String(item[TICKET_SLA_EVENT_FIELDS.eventType]) as TicketSlaEventType,
      occurredAt: new Date(String(item[TICKET_SLA_EVENT_FIELDS.occurredAt] || item.Created)),
      actor: typeof author === "object" && author.Title
        ? author.Title
        : "System",
      state: "OnTrack",
    };
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE) throw new Error("TSS_TICKET_SLA_EVENTS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE;
  }

  private ensurePositiveId(value: number | undefined, field: string): asserts value is number {
    if (!Number.isInteger(value) || (value || 0) <= 0) {
      throw new Error(`${field} must be a positive integer.`);
    }
  }

  private toSharePointType(type: TicketSlaEventType): "START" | "WARN" | "PAUSE" | "RESUME" | "BREACH" | "MET" {
    if (type === "SLA_STARTED" || type === "FIRST_RESPONSE_RECORDED" || type === "TICKET_RESOLVED") return "START";
    if (type === "SLA_BREACHED") return "BREACH";
    if (type === "SLA_MET") return "MET";
    if (type === "SLA_RESUMED") return "RESUME";
    if (type.indexOf("PAUSE") >= 0) return "PAUSE";
    return "WARN";
  }
}
