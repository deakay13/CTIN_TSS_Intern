import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { TICKET_SLA_FIELDS } from "../config/supportSlaSharePointSchema";
import type {
  ITicketSlaRepository,
  ITicketSlaSnapshot,
  TicketSlaLifecycleState,
} from "../models/ITicketSlaLifecycle";

interface ILookupValue { Id: number; Title?: string; }
type ITicketSlaItem = Record<string, string | number | ILookupValue | undefined>;

/**
 * SharePoint adapter for the verified Phase 04 fields.
 * The complete immutable policy/calendar snapshot remains in the domain object;
 * SharePoint schema validation must pass before this adapter is enabled in live mode.
 */
export default class TicketSlaRepository extends ListRepository implements ITicketSlaRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getByTicketId(ticketId: number): Promise<ITicketSlaSnapshot | undefined> {
    const result = await this.getItems<ITicketSlaItem>(this.listTitle(), {
      select: [
        "Id",
        "Title",
        "TicketId/Id",
        "SLADefinitionId/Id",
        TICKET_SLA_FIELDS.responseDueAt,
        TICKET_SLA_FIELDS.onsiteDueAt,
        TICKET_SLA_FIELDS.workaroundDueAt,
        TICKET_SLA_FIELDS.resolutionDueAt,
        TICKET_SLA_FIELDS.status,
        TICKET_SLA_FIELDS.responseMinutesActual,
        TICKET_SLA_FIELDS.resolutionMinutesActual,
        "Created",
        "Modified",
      ],
      expand: ["TicketId", "SLADefinitionId"],
      filter: `TicketId/Id eq ${ticketId}`,
      top: 2,
    });
    if (result.items.length > 1) throw new Error("Ticket has more than one SLA snapshot.");
    return result.items.length ? this.map(result.items[0], ticketId) : undefined;
  }

  public async getAll(): Promise<readonly ITicketSlaSnapshot[]> {
    const lookupField = TICKET_SLA_FIELDS.ticketLookup;
    const items = await this.getAllItems<ITicketSlaItem>(this.listTitle(), {
      select: this.selectFields(),
      expand: [lookupField, "SLADefinitionId"],
      orderBy: [{ field: "Created", ascending: false }],
      top: 200,
    });
    return items.reduce<ITicketSlaSnapshot[]>((snapshots, item) => {
      try {
        const ticket = item[lookupField];
        if (!ticket || typeof ticket !== "object" || !Number.isInteger(ticket.Id)) {
          throw new Error("Ticket SLA has an invalid TicketId lookup.");
        }
        snapshots.push(this.map(item, ticket.Id));
      } catch (caught) {
        // A stale/orphaned projection must not hide every valid Ticket SLA
        // from the administration page. The row remains available for data
        // cleanup in SharePoint while valid projections continue to load.
        console.warn("Ignoring invalid Ticket SLA projection.", {
          id: item.Id,
          error: caught,
        });
      }
      return snapshots;
    }, []);
  }

  public async save(snapshot: ITicketSlaSnapshot): Promise<ITicketSlaSnapshot> {
    const clocks = snapshot.projection?.clocks;
    const values: Record<string, unknown> = {
      Title: snapshot.ticketCode,
      TicketIdId: snapshot.ticketId,
      [TICKET_SLA_FIELDS.responseDueAt]: clocks?.response?.dueAt.toISOString(),
      [TICKET_SLA_FIELDS.onsiteDueAt]: clocks?.onsite?.dueAt.toISOString(),
      [TICKET_SLA_FIELDS.workaroundDueAt]: clocks?.workaround?.dueAt.toISOString(),
      [TICKET_SLA_FIELDS.resolutionDueAt]: clocks?.resolution?.dueAt.toISOString(),
      [TICKET_SLA_FIELDS.status]: this.toSharePointStatus(snapshot.state),
      [TICKET_SLA_FIELDS.responseMinutesActual]: snapshot.actuals.responseMinutesActual,
      [TICKET_SLA_FIELDS.resolutionMinutesActual]: snapshot.actuals.resolutionMinutesActual,
    };
    const policyId = snapshot.projection?.policy.id || snapshot.policyId;
    if (!snapshot.id && (!policyId || policyId <= 0)) {
      throw new Error("A new Ticket SLA requires its SLADefinitionId snapshot.");
    }
    if (policyId) {
      values.SLADefinitionIdId = policyId;
    }
    const compact = Object.keys(values).reduce<Record<string, unknown>>((result, key) => {
      if (values[key] !== undefined) result[key] = values[key];
      return result;
    }, {});
    if (snapshot.id) {
      await this.updateItem(this.listTitle(), snapshot.id, compact);
      return snapshot;
    }
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), compact);
    return { ...snapshot, id: created.Id };
  }

  private map(item: ITicketSlaItem, ticketId: number): ITicketSlaSnapshot {
    const state = this.fromSharePointStatus(item[TICKET_SLA_FIELDS.status]);
    return {
      id: Number(item.Id),
      ticketId,
      ticketCode: String(item.Title || ticketId),
      policyId: this.lookupId(item.SLADefinitionId),
      projectId: 0,
      severity: "Medium",
      state,
      persistedDueAt: {
        response: this.date(item[TICKET_SLA_FIELDS.responseDueAt]),
        onsite: this.date(item[TICKET_SLA_FIELDS.onsiteDueAt]),
        workaround: this.date(item[TICKET_SLA_FIELDS.workaroundDueAt]),
        resolution: this.date(item[TICKET_SLA_FIELDS.resolutionDueAt]),
      },
      actuals: {
        responseMinutesActual: this.number(item[TICKET_SLA_FIELDS.responseMinutesActual]),
        resolutionMinutesActual: this.number(item[TICKET_SLA_FIELDS.resolutionMinutesActual]),
      },
      pauseHistory: [],
      createdAt: new Date(String(item.Created)),
      updatedAt: new Date(String(item.Modified)),
    };
  }

  private selectFields(): string[] {
    const lookupField = TICKET_SLA_FIELDS.ticketLookup;
    return [
      "Id",
      "Title",
      `${lookupField}/Id`,
      `${lookupField}/Title`,
      "SLADefinitionId/Id",
      TICKET_SLA_FIELDS.responseDueAt,
      TICKET_SLA_FIELDS.onsiteDueAt,
      TICKET_SLA_FIELDS.workaroundDueAt,
      TICKET_SLA_FIELDS.resolutionDueAt,
      TICKET_SLA_FIELDS.status,
      TICKET_SLA_FIELDS.responseMinutesActual,
      TICKET_SLA_FIELDS.resolutionMinutesActual,
      "Created",
      "Modified",
    ];
  }

  private number(value: ITicketSlaItem[string]): number | undefined {
    return typeof value === "number" ? value : undefined;
  }

  private lookupId(value: ITicketSlaItem[string]): number | undefined {
    return typeof value === "object" && value && Number.isInteger(value.Id)
      ? value.Id
      : undefined;
  }

  private date(value: ITicketSlaItem[string]): Date | undefined {
    if (typeof value !== "string" || !value) return undefined;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) throw new Error("Ticket SLA has an invalid due date.");
    return parsed;
  }

  /** SharePoint uses the BA display choices; domain code uses stable identifiers. */
  private fromSharePointStatus(value: ITicketSlaItem[string]): TicketSlaLifecycleState {
    switch (value) {
      case "On Track": return "OnTrack";
      case "At Risk": return "AtRisk";
      case "Breached": return "Breached";
      case "Met": return "Met";
      default: throw new Error("Ticket SLA has an invalid SlaStatus.");
    }
  }

  private toSharePointStatus(
    state: TicketSlaLifecycleState,
  ): "On Track" | "At Risk" | "Breached" | "Met" | undefined {
    switch (state) {
      case "OnTrack": return "On Track";
      // The live list has no separate Warning choice. Warning is the first
      // risk threshold and must still be visible in the durable projection;
      // the precise domain state remains in the event audit JSON.
      case "Warning": return "At Risk";
      case "AtRisk": return "At Risk";
      case "Breached": return "Breached";
      case "Met": return "Met";
      // Warning is an outbox threshold, while Pause is represented by events.
      // Neither is a SlaStatus choice in the BA-approved SharePoint schema.
      default: return undefined;
    }
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) throw new Error("TSS_TICKET_SLA_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_SLA_LIST_TITLE;
  }
}
