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

interface ILookupValue {
  Id: number;
  Title?: string;
  TicketCode?: string;
  SlaCode?: string;
  ProjectId?: ILookupValue;
  ProjectCode?: string;
  ProjectName?: string;
  SeverityId?: ILookupValue;
  SeverityCode?: string;
  FirstResponseAt?: string;
  OnsiteAt?: string;
  WorkaroundAt?: string;
  ResolvedAt?: string;
}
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
      select: this.selectFields(),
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

  public async getDueForNotificationEvaluation(
    asOf: Date,
    batchSize: number,
  ): Promise<readonly ITicketSlaSnapshot[]> {
    if (Number.isNaN(asOf.getTime())) throw new Error("SLA evaluation time is invalid.");
    if (!Number.isInteger(batchSize) || batchSize <= 0 || batchSize >= 5000) {
      throw new Error("SLA evaluation batch size must be an integer in [1, 4999].");
    }
    const lookupField = TICKET_SLA_FIELDS.ticketLookup;
    const result = await this.getItems<ITicketSlaItem>(this.listTitle(), {
      select: this.selectFields(),
      expand: [lookupField, "SLADefinitionId"],
      filter: `${TICKET_SLA_FIELDS.nextSlaActionAt} le '${asOf.toISOString()}'`,
      orderBy: [
        { field: TICKET_SLA_FIELDS.nextSlaActionAt, ascending: true },
        { field: "Id", ascending: true },
      ],
      top: batchSize,
    });
    return result.items.map((item) => {
      const ticket = this.lookup(item[lookupField]);
      return this.map(item, ticket.Id);
    });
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
      [TICKET_SLA_FIELDS.policyRevisionLabel]:
        snapshot.projection?.policy.revisionLabel ||
        snapshot.policyRevisionLabel,
      [TICKET_SLA_FIELDS.responseMinutesActual]: snapshot.actuals.responseMinutesActual ?? null,
      [TICKET_SLA_FIELDS.resolutionMinutesActual]: snapshot.actuals.resolutionMinutesActual ?? null,
      [TICKET_SLA_FIELDS.nextSlaActionAt]: snapshot.nextSlaActionAt?.toISOString() ?? null,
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
    const ticket = this.lookup(item[TICKET_SLA_FIELDS.ticketLookup]);
    const policy = this.lookup(item.SLADefinitionId);
    const policyRevisionLabel = this.text(
      item[TICKET_SLA_FIELDS.policyRevisionLabel],
    );
    // The live TicketId lookup exposes TicketCode only (per the BA/schema).
    // Project, severity and milestone actuals belong to TSS_Tickets and are
    // hydrated by the SLA workspace's single Ticket projection; do not add
    // unsupported TicketId/ProjectId paths to this query.
    // TSS_TicketSLA does not contain ProjectId/SeverityId or milestone
    // actuals. Those values are owned by TSS_Tickets and are hydrated by the
    // administration workspace from one minimal batch projection.
    return {
      id: Number(item.Id),
      ticketId: ticket.Id || ticketId,
      ticketCode: String(ticket.TicketCode || item.Title || ticketId),
      policyId: policy.Id,
      policyCode: policy.SlaCode,
      policyRevisionLabel,
      policyVersion: policyRevisionLabel
        ? this.compatibilityVersion(policyRevisionLabel)
        : undefined,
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
      nextSlaActionAt: this.date(item[TICKET_SLA_FIELDS.nextSlaActionAt]),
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
      `${lookupField}/TicketCode`,
      "SLADefinitionId/Id",
      "SLADefinitionId/SlaCode",
      TICKET_SLA_FIELDS.policyRevisionLabel,
      TICKET_SLA_FIELDS.responseDueAt,
      TICKET_SLA_FIELDS.onsiteDueAt,
      TICKET_SLA_FIELDS.workaroundDueAt,
      TICKET_SLA_FIELDS.resolutionDueAt,
      TICKET_SLA_FIELDS.status,
      TICKET_SLA_FIELDS.responseMinutesActual,
      TICKET_SLA_FIELDS.resolutionMinutesActual,
      TICKET_SLA_FIELDS.nextSlaActionAt,
      "Created",
      "Modified",
    ];
  }

  private number(value: ITicketSlaItem[string]): number | undefined {
    return typeof value === "number" ? value : undefined;
  }

  private text(value: ITicketSlaItem[string]): string | undefined {
    return typeof value === "string" && value.trim()
      ? value.trim()
      : undefined;
  }

  private compatibilityVersion(revisionLabel: string): number | undefined {
    const major = Number.parseInt(revisionLabel.split(".")[0], 10);
    return Number.isInteger(major) && major > 0 ? major : undefined;
  }

  private lookupId(value: ITicketSlaItem[string]): number | undefined {
    return typeof value === "object" && value && Number.isInteger(value.Id)
      ? value.Id
      : undefined;
  }

  private lookup(value: ITicketSlaItem[string]): ILookupValue {
    if (!value || typeof value !== "object" || !Number.isInteger(value.Id)) {
      throw new Error("Ticket SLA lookup value is invalid.");
    }
    return value;
  }

  private toSeverity(value: string | undefined): ITicketSlaSnapshot["severity"] {
    return value === "Critical" || value === "Major" || value === "High" ||
      value === "Medium" || value === "Low" ? value : "Medium";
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
      case "Not Started": return "NotStarted";
      case "On Track": return "OnTrack";
      case "At Risk": return "AtRisk";
      case "Warning":
        console.warn("[SLA_LEGACY_STATUS_MAPPED] Warning is mapped to AtRisk.");
        return "AtRisk";
      case "Breached": return "Breached";
      case "Met": return "Met";
      case "Paused":
        console.warn("[SLA_LEGACY_STATUS_MAPPED] Paused is mapped to OnTrack; pause is read from workflow audit.");
        return "OnTrack";
      case "Not Configured": return "NotConfigured";
      default: throw new Error("Ticket SLA has an invalid SlaStatus.");
    }
  }

  private toSharePointStatus(
    state: TicketSlaLifecycleState,
  ): "Not Started" | "On Track" | "At Risk" | "Breached" | "Met" {
    switch (state) {
      case "NotStarted": return "Not Started";
      case "OnTrack": return "On Track";
      case "AtRisk": return "At Risk";
      case "Breached": return "Breached";
      case "Met": return "Met";
      case "NotConfigured":
        throw new Error("Ticket SLA cannot be persisted before its SLA configuration is complete.");
    }
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) throw new Error("TSS_TICKET_SLA_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_SLA_LIST_TITLE;
  }
}
