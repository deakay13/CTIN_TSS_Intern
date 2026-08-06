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
type SharePointTimelineEventType = "START" | "WARN" | "PAUSE" | "RESUME" | "BREACH" | "MET";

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
        `${TICKET_SLA_EVENT_FIELDS.ticketLookup}/Title`,
        "Author/Title",
        TICKET_SLA_EVENT_FIELDS.eventType,
        TICKET_SLA_EVENT_FIELDS.occurredAt,
        "Created",
      ],
      expand: [lookupField, TICKET_SLA_EVENT_FIELDS.ticketLookup, "Author"],
      filter: `${lookupField}Id eq ${ticketSlaId}`,
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return items.map((item) => this.map(item, ticketId));
  }

  public async append(event: ITicketSlaEvent): Promise<ITicketSlaEvent> {
    this.ensurePositiveId(event.ticketSlaId, "TicketSLAId");
    this.ensurePositiveId(event.ticketId, "TicketId");
    const eventType = this.toSharePointEventType(event.type);
    // Audit-only lifecycle events have no physical timeline representation.
    if (!eventType) return event;

    const escapedKey = event.eventKey.replace(/'/g, "''");
    const existing = await this.getItems<ITicketSlaEventItem>(this.listTitle(), {
      select: ["Id"],
      filter: `${TICKET_SLA_EVENT_FIELDS.idempotencyKey} eq '${escapedKey}'`,
      top: 1,
    });
    // Keep compatibility with records written before IdempotencyKey existed.
    const legacyExisting = existing.items.length
      ? existing
      : await this.getItems<ITicketSlaEventItem>(this.listTitle(), {
        select: ["Id"],
        filter: `Title eq '${escapedKey}'`,
        top: 1,
      });
    if (legacyExisting.items.length) return { ...event, id: Number(legacyExisting.items[0].Id) };

    const created = await this.addItem<{ Id?: number }>(this.listTitle(), {
      Title: event.eventKey,
      [`${TICKET_SLA_EVENT_FIELDS.ticketSlaLookup}Id`]: event.ticketSlaId,
      [`${TICKET_SLA_EVENT_FIELDS.ticketLookup}Id`]: event.ticketId,
      [TICKET_SLA_EVENT_FIELDS.eventType]: eventType,
      [TICKET_SLA_EVENT_FIELDS.occurredAt]: event.occurredAt.toISOString(),
      [TICKET_SLA_EVENT_FIELDS.idempotencyKey]: event.eventKey,
      [TICKET_SLA_EVENT_FIELDS.newValueJson]: JSON.stringify({
        type: event.type,
        state: event.state,
        detail: event.detail,
        actor: event.actor,
      }),
    });
    return { ...event, id: created.Id };
  }

  private map(item: ITicketSlaEventItem, ticketId: number): ITicketSlaEvent {
    const lookup = item[TICKET_SLA_EVENT_FIELDS.ticketSlaLookup];
    const ticketSlaId = typeof lookup === "object" ? lookup.Id : undefined;
    const ticketCode = typeof lookup === "object" ? lookup.Title : undefined;
    const ticketLookup = item[TICKET_SLA_EVENT_FIELDS.ticketLookup];
    const author = item.Author;
    return {
      id: Number(item.Id),
      eventKey: String(item.Title),
      ticketSlaId,
      ticketId: typeof ticketLookup === "object" ? ticketLookup.Id : ticketId,
      ticketCode: ticketCode || String(ticketId),
      projectId: 0,
      type: this.fromSharePointEventType(item[TICKET_SLA_EVENT_FIELDS.eventType]),
      occurredAt: new Date(String(item[TICKET_SLA_EVENT_FIELDS.occurredAt] || item.Created)),
      actor: typeof author === "object" && author.Title ? author.Title : "System",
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

  private toSharePointEventType(type: TicketSlaEventType): SharePointTimelineEventType | undefined {
    switch (type) {
      case "SLA_STARTED":
      case "FIRST_RESPONSE_RECORDED":
      case "TICKET_RESOLVED": return "START";
      case "SLA_WARNING":
      case "SLA_AT_RISK": return "WARN";
      case "SLA_PAUSED": return "PAUSE";
      case "SLA_RESUMED": return "RESUME";
      case "SLA_BREACHED": return "BREACH";
      case "SLA_MET": return "MET";
      default: return undefined;
    }
  }

  private fromSharePointEventType(value: ITicketSlaEventItem[string]): TicketSlaEventType {
    switch (value) {
      case "START": return "SLA_STARTED";
      case "WARN": return "SLA_WARNING";
      case "PAUSE": return "SLA_PAUSED";
      case "RESUME": return "SLA_RESUMED";
      case "BREACH": return "SLA_BREACHED";
      case "MET": return "SLA_MET";
      default: throw new Error("Ticket SLA event has an invalid EventType.");
    }
  }
}
