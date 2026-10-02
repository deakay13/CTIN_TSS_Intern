import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { TICKET_SLA_EVENT_FIELDS } from "../config/supportSlaSharePointSchema";
import {
  TICKET_SLA_LIFECYCLE_STATES,
  TICKET_SLA_EVENT_TYPES,
} from "../models/ITicketSlaLifecycle";
import type {
  ITicketSlaEvent,
  ITicketSlaEventRepository,
  TicketSlaLifecycleState,
  TicketSlaEventType,
} from "../models/ITicketSlaLifecycle";

interface ILookupValue {
  Id: number;
  Title?: string;
  TicketCode?: string;
  ProjectId?: ILookupValue;
  ProjectCode?: string;
  ProjectName?: string;
}
type ITicketSlaEventItem = Record<string, string | number | ILookupValue | undefined>;

const toSharePointEventType = (type: TicketSlaEventType): "START" | "WARN" | "PAUSE" | "RESUME" | "BREACH" | "MET" => {
  if (type === "SLA_STARTED" || type === "SLA_NOT_CONFIGURED" || type === "SLA_RECALCULATED") return "START";
  if (type === "SLA_WARNING" || type === "SLA_AT_RISK") return "WARN";
  if (type === "SLA_BREACHED") return "BREACH";
  if (type === "SLA_MET") return "MET";
  if (type === "SLA_RESUMED") return "RESUME";
  if (type === "SLA_PAUSE_REQUESTED" || type === "SLA_PAUSED") return "PAUSE";
  if (type === "FIRST_RESPONSE_RECORDED" || type === "SLA_PAUSE_APPROVED" || type === "SLA_PAUSE_REJECTED") return type === "SLA_PAUSE_APPROVED" ? "PAUSE" : type === "SLA_PAUSE_REJECTED" ? "START" : "MET";
  // The live EventType choice predates milestone events. Keep the durable
  // choice valid and retain the exact milestone in NewValueJson/auditJson.
  if (type === "ONSITE_RECORDED" || type === "WORKAROUND_RECORDED" ||
    type === "TICKET_RESOLVED" || type === "TICKET_CLOSED" ||
    type === "TICKET_REOPENED" || type === "TICKET_CANCELLED") return "START";
  throw new Error(`Unsupported SLA event type '${type}'.`);
};

const fromSharePointEventType = (value: unknown): TicketSlaEventType => {
  if (value === "WARN") return "SLA_WARNING";
  if (value === "PAUSE") return "SLA_PAUSED";
  if (value === "RESUME") return "SLA_RESUMED";
  if (value === "BREACH") return "SLA_BREACHED";
  if (value === "MET") return "SLA_MET";
  return "SLA_STARTED";
};

const auditJson = (event: ITicketSlaEvent): string => JSON.stringify({
  type: event.type,
  actor: event.actor,
  state: event.state,
  target: event.target,
  detail: event.detail,
});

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
        `${TICKET_SLA_EVENT_FIELDS.ticketLookup}/Id`,
        `${TICKET_SLA_EVENT_FIELDS.ticketLookup}/TicketCode`,
        `${lookupField}/Id`,
        `${lookupField}/Title`,
        "Author/Title",
        TICKET_SLA_EVENT_FIELDS.eventType,
        TICKET_SLA_EVENT_FIELDS.idempotencyKey,
        TICKET_SLA_EVENT_FIELDS.previousValueJson,
        TICKET_SLA_EVENT_FIELDS.newValueJson,
        TICKET_SLA_EVENT_FIELDS.occurredAt,
        "Created",
      ],
      expand: [TICKET_SLA_EVENT_FIELDS.ticketLookup, lookupField, "Author"],
      filter: `${lookupField}Id eq ${ticketSlaId}`,
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return items.reduce<ITicketSlaEvent[]>((events, item) => {
      try {
        events.push(this.map(item, ticketId));
      } catch (caught) {
        console.warn("Ignoring invalid SLA event item.", {
          id: item.Id,
          ticketSlaId,
          error: caught,
        });
      }
      return events;
    }, []);
  }

  public async append(event: ITicketSlaEvent): Promise<ITicketSlaEvent> {
    this.ensurePositiveId(event.ticketId, "TicketId");
    this.ensurePositiveId(event.ticketSlaId, "TicketSLAId");
    const escapedKey = event.eventKey.replace(/'/g, "''");
    const existing = await this.getItems<ITicketSlaEventItem>(this.listTitle(), {
      select: ["Id", TICKET_SLA_EVENT_FIELDS.idempotencyKey],
      filter: `${TICKET_SLA_EVENT_FIELDS.idempotencyKey} eq '${escapedKey}'`,
      top: 1,
    });
    if (existing.items.length) return { ...event, id: Number(existing.items[0].Id) };
    let persistedEventType: "START" | "WARN" | "PAUSE" | "RESUME" | "BREACH" | "MET";
    try {
      persistedEventType = toSharePointEventType(event.type);
    } catch (error) {
      throw new Error(`[SLA_EVENT_MAPPING_FAILED] correlationId=${event.eventKey}: ${error instanceof Error ? error.message : String(error)}`);
    }
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), {
      Title: event.eventKey,
      [`${TICKET_SLA_EVENT_FIELDS.ticketLookup}Id`]: event.ticketId,
      [`${TICKET_SLA_EVENT_FIELDS.ticketSlaLookup}Id`]: event.ticketSlaId,
      [TICKET_SLA_EVENT_FIELDS.eventType]: persistedEventType,
      [TICKET_SLA_EVENT_FIELDS.idempotencyKey]: event.eventKey,
      [TICKET_SLA_EVENT_FIELDS.occurredAt]: event.occurredAt.toISOString(),
      [TICKET_SLA_EVENT_FIELDS.previousValueJson]: event.previousValueJson || JSON.stringify({ state: event.state }),
      [TICKET_SLA_EVENT_FIELDS.newValueJson]: event.newValueJson || auditJson(event),
    });
    return { ...event, id: created.Id };
  }

  private map(item: ITicketSlaEventItem, ticketId: number): ITicketSlaEvent {
    const lookup = item[TICKET_SLA_EVENT_FIELDS.ticketSlaLookup];
    const ticketLookup = item[TICKET_SLA_EVENT_FIELDS.ticketLookup];
    const ticketSlaId = typeof lookup === "object" ? lookup.Id : undefined;
    if (!ticketSlaId || !Number.isInteger(ticketSlaId)) {
      throw new Error("SLA event has an invalid TicketSLAId lookup.");
    }
    if (!ticketLookup || typeof ticketLookup !== "object" || !Number.isInteger(ticketLookup.Id)) {
      throw new Error("SLA event has an invalid TicketId lookup.");
    }
    const ticketCode = typeof ticketLookup === "object"
      ? ticketLookup.TicketCode
      : typeof lookup === "object" ? lookup.Title : undefined;
    const author = item.Author;
    const audit = this.parseAudit(item[TICKET_SLA_EVENT_FIELDS.newValueJson]);
    const previousValueJson = this.optionalJson(item[TICKET_SLA_EVENT_FIELDS.previousValueJson]);
    const newValueJson = this.optionalJson(item[TICKET_SLA_EVENT_FIELDS.newValueJson]);
    const persistedType = fromSharePointEventType(item[TICKET_SLA_EVENT_FIELDS.eventType]);
    // START is the legacy SharePoint choice for both SLA_STARTED and
    // SLA_RECALCULATED. Keep recalculation history readable when an older or
    // malformed audit payload no longer contains the nested event object.
    const type = audit.type || (
      persistedType === "SLA_STARTED" && this.hasRecalculationSnapshot(item[TICKET_SLA_EVENT_FIELDS.newValueJson])
        ? "SLA_RECALCULATED"
        : persistedType
    );
    return {
      id: Number(item.Id),
      eventKey: String(item[TICKET_SLA_EVENT_FIELDS.idempotencyKey] || item.Title),
      ticketSlaId,
      ticketId: ticketLookup.Id || ticketId,
      ticketCode: ticketCode || String(ticketId),
      projectId: 0,
      type,
      occurredAt: new Date(String(item[TICKET_SLA_EVENT_FIELDS.occurredAt] || item.Created)),
      actor: audit.actor || (typeof author === "object" && author.Title ? author.Title : "System"),
      target: audit.target,
      detail: audit.detail,
      state: this.mapState(audit.state),
      previousValueJson,
      newValueJson,
    };
  }

  private hasRecalculationSnapshot(value: ITicketSlaEventItem[string]): boolean {
    if (typeof value !== "string" || !value.trim()) return false;
    const parsed = this.parseJsonNote(value);
    if (!parsed || typeof parsed !== "object") return false;
    const snapshot = (parsed as Record<string, unknown>).snapshot;
    return !!snapshot && typeof snapshot === "object" &&
      !!(snapshot as Record<string, unknown>).lastRecalculation;
  }

  /** Load the event list once for the SLA Events page; callers group by TicketSLAId. */
  public async getAll(): Promise<readonly ITicketSlaEvent[]> {
    const lookupField = TICKET_SLA_EVENT_FIELDS.ticketSlaLookup;
    const items = await this.getAllItems<ITicketSlaEventItem>(this.listTitle(), {
      select: [
        "Id",
        "Title",
        `${TICKET_SLA_EVENT_FIELDS.ticketLookup}/Id`,
        `${TICKET_SLA_EVENT_FIELDS.ticketLookup}/TicketCode`,
        `${lookupField}/Id`,
        `${lookupField}/Title`,
        "Author/Title",
        TICKET_SLA_EVENT_FIELDS.eventType,
        TICKET_SLA_EVENT_FIELDS.idempotencyKey,
        TICKET_SLA_EVENT_FIELDS.previousValueJson,
        TICKET_SLA_EVENT_FIELDS.newValueJson,
        TICKET_SLA_EVENT_FIELDS.occurredAt,
        "Created",
      ],
      expand: [TICKET_SLA_EVENT_FIELDS.ticketLookup, lookupField, "Author"],
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return items.reduce<ITicketSlaEvent[]>((events, item) => {
      try {
        events.push(this.map(item, 0));
      } catch (caught) {
        console.warn("Ignoring invalid SLA event item.", { id: item.Id, error: caught });
      }
      return events;
    }, []);
  }

  private optionalJson(value: ITicketSlaEventItem[string]): string | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;
    try {
      // NewValueJson/PreviousValueJson are Note fields. Some SharePoint
      // responses wrap their JSON in rich-text HTML; persist a normalized
      // JSON string so the SLA workspace can restore pause state reliably.
      const parsed = this.parseJsonNote(value);
      return parsed === undefined ? value : JSON.stringify(parsed);
    } catch (_error) {
      return value;
    }
  }

  private parseJsonNote(value: string): unknown {
    const decodeNumericEntity = (_match: string, code: string): string => {
      const radix = code.charAt(0).toLowerCase() === "x" ? 16 : 10;
      const digits = radix === 16 ? code.slice(1) : code;
      const number = Number.parseInt(digits, radix);
      return Number.isInteger(number) && number >= 0 && number <= 0x10ffff
        ? String.fromCodePoint(number)
        : _match;
    };
    const decodeEntities = (input: string): string => {
      let decoded = input;
      for (let pass = 0; pass < 5; pass += 1) {
        const next = decoded
          .replace(/&quot;|&#34;/gi, '"')
          .replace(/&apos;|&#39;/gi, "'")
          .replace(/&lt;/gi, "<")
          .replace(/&gt;/gi, ">")
          .replace(/&#123;/gi, "{")
          .replace(/&#125;/gi, "}")
          .replace(/&#91;/gi, "[")
          .replace(/&#93;/gi, "]")
          .replace(/&#x7b;/gi, "{")
          .replace(/&#x7d;/gi, "}")
          .replace(/&#x5b;/gi, "[")
          .replace(/&#x5d;/gi, "]")
          // SharePoint rich-text Notes may encode punctuation such as ':'
          // as a numeric entity (for example `&#58;`). Decode the remaining
          // decimal/hex entities so the JSON can be parsed and its event type
          // restored during SLA read-back.
          .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, decodeNumericEntity)
          .replace(/&amp;/gi, "&");
        if (next === decoded) break;
        decoded = next;
      }
      return decoded;
    };
    const candidates = [
      value.trim(),
      decodeEntities(value.replace(/<[^>]*>/g, "")).trim(),
    ];
    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate);
      } catch (_error) {
        const start = candidate.indexOf("{");
        const end = candidate.lastIndexOf("}");
        if (start >= 0 && end > start) {
          try {
            return JSON.parse(candidate.slice(start, end + 1));
          } catch (_nestedError) {
            // Try the next representation.
          }
        }
      }
    }
    return undefined;
  }

  private parseAudit(value: ITicketSlaEventItem[string]): Partial<Pick<ITicketSlaEvent, "type" | "actor" | "target" | "detail" | "state">> {
    if (typeof value !== "string" || !value.trim()) return {};
    try {
      const parsed = this.parseJsonNote(value) as Record<string, unknown> | undefined;
      if (!parsed || typeof parsed !== "object") return {};
      const event = parsed.event && typeof parsed.event === "object"
        ? parsed.event as Record<string, unknown>
        : parsed;
      return {
        type: typeof event.type === "string" && (TICKET_SLA_EVENT_TYPES as readonly string[]).indexOf(event.type) >= 0 ? event.type as TicketSlaEventType : undefined,
        actor: typeof event.actor === "string" ? event.actor : undefined,
        target: typeof event.target === "string" ? event.target as ITicketSlaEvent["target"] : undefined,
        detail: typeof event.detail === "string" ? event.detail : undefined,
        state: typeof event.state === "string" ? event.state as ITicketSlaEvent["state"] : undefined,
      };
    } catch (_error) {
      return {};
    }
  }

  private mapState(value: unknown): TicketSlaLifecycleState {
    if (value === "Warning") return "AtRisk";
    if (value === "Paused") return "OnTrack";
    if ((TICKET_SLA_LIFECYCLE_STATES as readonly string[]).indexOf(String(value)) >= 0) {
      return value as TicketSlaLifecycleState;
    }
    return "OnTrack";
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
}
