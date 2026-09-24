import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKETS_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import {
  TICKET_SEVERITIES,
  TICKET_SOURCES,
  TICKET_STATUSES,
  normalizeRegionCode,
  type SupportRegion,
  type TicketSeverity,
  type TicketSource,
  type TicketStatus,
} from "@features/supportCore";

import { TICKET_FIELDS } from "../config/ticketSharePointSchema";
import { TICKET_SCOPE_RESOLUTION_STATES } from "../contracts/ITicketContracts";
import type { ITicket } from "../models/ITicket";
import type { ITicketSla } from "@features/supportSla/models/ITicketSla";
import type { ITicketRepository } from "../models/ITicketRepository";

interface ISeverityLookupValue {
  Id: number;
  SeverityCode: string;
  Level: string;
}

type ITicketListItem = Record<
  string,
  string | number | ISeverityLookupValue | undefined
>;

export default class TicketRepository extends ListRepository implements ITicketRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getById(id: number): Promise<ITicket | undefined> {
    const item = await this.getItemById<ITicketListItem>(this.getConfiguredListTitle(), id, {
      select: [
        ...Object.values(TICKET_FIELDS).filter(
          (field) =>
            field !== TICKET_FIELDS.severityLookup &&
            field !== TICKET_FIELDS.severityLookupId,
        ),
        `${TICKET_FIELDS.severityLookup}/Id`,
        `${TICKET_FIELDS.severityLookup}/SeverityCode`,
        `${TICKET_FIELDS.severityLookup}/Level`,
      ],
      expand: [TICKET_FIELDS.severityLookup],
    });
    return item ? this.mapTicket(item) : undefined;
  }

  /** Read model used by runtime-level integrations such as the SLA workspace. */
  public async getAll(): Promise<readonly ITicket[]> {
    const items = await this.getAllItems<ITicketListItem>(this.getConfiguredListTitle(), {
      select: this.ticketSelect(),
      expand: [TICKET_FIELDS.severityLookup],
      orderBy: [{ field: TICKET_FIELDS.id, ascending: false }],
      top: 200,
    });
    return items.map((item) => this.mapTicket(item));
  }

  public async update(id: number, changes: Partial<ITicket>): Promise<ITicket> {
    await this.updateItem(this.getConfiguredListTitle(), id, this.toSharePointUpdate(changes));
    const updatedTicket = await this.getById(id);
    if (!updatedTicket) throw new Error(`Ticket #${id} was not found after update.`);
    return updatedTicket;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKETS_LIST_TITLE;
  }

  private ticketSelect(): string[] {
    return [
      ...Object.values(TICKET_FIELDS).filter(
        (field) =>
          field !== TICKET_FIELDS.severityLookup &&
          field !== TICKET_FIELDS.severityLookupId,
      ),
      `${TICKET_FIELDS.severityLookup}/Id`,
      `${TICKET_FIELDS.severityLookup}/SeverityCode`,
      `${TICKET_FIELDS.severityLookup}/Level`,
    ];
  }

  private mapTicket(item: ITicketListItem): ITicket {
    const severity = this.getOptionalSeverity(item);
    const scopeResolutionState = this.getOptionalChoice(
      item,
      TICKET_FIELDS.scopeResolutionState,
      TICKET_SCOPE_RESOLUTION_STATES,
    );
    return {
      id: this.getRequiredNumber(item, TICKET_FIELDS.id),
      ticketNumber: this.getRequiredString(item, TICKET_FIELDS.ticketNumber),
      source: this.getChoice(item, TICKET_FIELDS.source, TICKET_SOURCES),
      status: this.getChoice(item, TICKET_FIELDS.status, TICKET_STATUSES),
      region: this.toSupportRegion(
        this.getOptionalString(item, TICKET_FIELDS.region) || this.getOptionalString(item, "Region"),
      ),
      summary: this.getRequiredString(item, TICKET_FIELDS.summary),
      requesterEmail: this.getRequiredString(item, TICKET_FIELDS.requesterEmail),
      severityId: severity?.id,
      severity: severity?.code,
      severityLevel: severity?.level,
      scopeStatus: scopeResolutionState === "Matched" || scopeResolutionState === "Corrected"
        ? "InScope"
        : scopeResolutionState,
      supportProjectId: this.getOptionalNumber(item, TICKET_FIELDS.supportProjectId),
      assetId: this.getOptionalNumber(item, TICKET_FIELDS.assetId),
      slaPolicyId: this.getOptionalNumber(item, TICKET_FIELDS.slaPolicyId),
      sla: this.getOptionalSla(item, TICKET_FIELDS.slaJson),
      assigneeEmail: this.getOptionalString(item, TICKET_FIELDS.assigneeEmail),
      rootCause: this.getOptionalString(item, TICKET_FIELDS.rootCause),
      workaround: this.getOptionalString(item, TICKET_FIELDS.workaround),
      resolution: this.getOptionalString(item, TICKET_FIELDS.resolution),
    };
  }

  private toSharePointUpdate(changes: Partial<ITicket>): Record<string, unknown> {
    const fields: Array<[keyof ITicket, string]> = [
      ["status", TICKET_FIELDS.status],
      ["supportProjectId", TICKET_FIELDS.supportProjectId],
      ["assetId", TICKET_FIELDS.assetId],
      ["slaPolicyId", TICKET_FIELDS.slaPolicyId],
      ["sla", TICKET_FIELDS.slaJson],
      ["assigneeEmail", TICKET_FIELDS.assigneeEmail],
      ["rootCause", TICKET_FIELDS.rootCause],
      ["workaround", TICKET_FIELDS.workaround],
      ["resolution", TICKET_FIELDS.resolution],
    ];

    const update = fields.reduce<Record<string, unknown>>((result, [property, field]) => {
      const value = changes[property];
      if (value !== undefined) result[field] = property === "sla" ? JSON.stringify(value) : value;
      return result;
    }, {});
    if (changes.severityId !== undefined) {
      update[TICKET_FIELDS.severityLookupId] = changes.severityId;
    }
    return update;
  }

  private getOptionalSeverity(
    item: ITicketListItem,
  ): { id: number; code: TicketSeverity; level: string } | undefined {
    const value = item[TICKET_FIELDS.severityLookup];
    if (value === undefined) return undefined;
    if (!value || typeof value !== "object") {
      throw new Error(`Ticket field '${TICKET_FIELDS.severityLookup}' is invalid.`);
    }
    if (
      typeof value.Id !== "number" ||
      typeof value.SeverityCode !== "string" ||
      typeof value.Level !== "string" ||
      TICKET_SEVERITIES.indexOf(value.SeverityCode as TicketSeverity) < 0
    ) {
      throw new Error(`Ticket field '${TICKET_FIELDS.severityLookup}' is invalid.`);
    }
    return {
      id: value.Id,
      code: value.SeverityCode as TicketSeverity,
      level: value.Level,
    };
  }

  private getChoice<T extends string>(
    item: ITicketListItem,
    field: string,
    values: readonly T[],
  ): T {
    const value = this.getRequiredString(item, field);
    if (values.indexOf(value as T) < 0) throw new Error(`Ticket field '${field}' is invalid.`);
    return value as T;
  }

  private getOptionalChoice<T extends string>(
    item: ITicketListItem,
    field: string,
    values: readonly T[],
  ): T | undefined {
    const value = this.getOptionalString(item, field);
    if (!value) return undefined;
    if (values.indexOf(value as T) < 0) throw new Error(`Ticket field '${field}' is invalid.`);
    return value as T;
  }

  private toSupportRegion(value?: string): SupportRegion | undefined {
    switch (normalizeRegionCode(value)) {
      case "ALL":
      case "NATIONWIDE":
        return "All";
      case "NORTH":
        return "North";
      case "CENTRAL":
        return "Central";
      case "SOUTH":
        return "South";
      default:
        return undefined;
    }
  }

  private getRequiredString(item: ITicketListItem, field: string): string {
    const value = this.getOptionalString(item, field);
    if (!value) throw new Error(`Ticket field '${field}' is required.`);
    return value;
  }

  private getOptionalString(item: ITicketListItem, field: string): string | undefined {
    const value = item[field];
    return typeof value === "string" && value.trim() ? value : undefined;
  }

  private getRequiredNumber(item: ITicketListItem, field: string): number {
    const value = this.getOptionalNumber(item, field);
    if (value === undefined) throw new Error(`Ticket field '${field}' is required.`);
    return value;
  }

  private getOptionalNumber(item: ITicketListItem, field: string): number | undefined {
    const value = item[field];
    return typeof value === "number" ? value : undefined;
  }

  private getOptionalSla(item: ITicketListItem, field: string): ITicketSla | undefined {
    const serialized = this.getOptionalString(item, field);
    if (!serialized) return undefined;
    const parsed: unknown = JSON.parse(serialized);
    if (!parsed || typeof parsed !== "object") throw new Error(`Ticket field '${field}' is invalid.`);
    const serializedSla = parsed as ITicketSla;
    const clocks = Object.keys(serializedSla.clocks).reduce<ITicketSla["clocks"]>((result, key) => {
      const target = serializedSla.clocks[key as keyof ITicketSla["clocks"]];
      if (!target) return result;
      result[key as keyof ITicketSla["clocks"]] = {
        ...target,
        dueAt: this.toDate(target.dueAt, field),
        clock: {
          ...target.clock,
          startedAt: this.toDate(target.clock.startedAt, field),
          pausedAt: target.clock.pausedAt ? this.toDate(target.clock.pausedAt, field) : undefined,
        },
      };
      return result;
    }, {});
    return {
      ...serializedSla,
      startedAt: this.toDate(serializedSla.startedAt, field),
      clocks,
    };
  }

  private toDate(value: Date, field: string): Date {
    const date = new Date(value as unknown as string);
    if (Number.isNaN(date.getTime())) throw new Error(`Ticket field '${field}' contains an invalid date.`);
    return date;
  }
}
