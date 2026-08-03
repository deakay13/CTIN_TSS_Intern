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
      expand: ["TicketId"],
      filter: `TicketId/Id eq ${ticketId}`,
      top: 2,
    });
    if (result.items.length > 1) throw new Error("Ticket has more than one SLA snapshot.");
    return result.items.length ? this.map(result.items[0], ticketId) : undefined;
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
      [TICKET_SLA_FIELDS.status]: snapshot.state,
      [TICKET_SLA_FIELDS.responseMinutesActual]: snapshot.actuals.responseMinutesActual,
      [TICKET_SLA_FIELDS.resolutionMinutesActual]: snapshot.actuals.resolutionMinutesActual,
    };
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
    const state = String(item[TICKET_SLA_FIELDS.status]) as TicketSlaLifecycleState;
    return {
      id: Number(item.Id),
      ticketId,
      ticketCode: String(item.Title || ticketId),
      projectId: 0,
      severity: "Medium",
      state,
      actuals: {
        responseMinutesActual: this.number(item[TICKET_SLA_FIELDS.responseMinutesActual]),
        resolutionMinutesActual: this.number(item[TICKET_SLA_FIELDS.resolutionMinutesActual]),
      },
      pauseHistory: [],
      createdAt: new Date(String(item.Created)),
      updatedAt: new Date(String(item.Modified)),
    };
  }

  private number(value: ITicketSlaItem[string]): number | undefined {
    return typeof value === "number" ? value : undefined;
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) throw new Error("TSS_TICKET_SLA_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_SLA_LIST_TITLE;
  }
}
