import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKETS_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import {
  SUPPORT_REGIONS,
  TICKET_SEVERITIES,
  TICKET_SOURCES,
  TICKET_STATUSES,
  type SupportRegion,
  type TicketSeverity,
  type TicketSource,
  type TicketStatus,
} from "@features/supportCore";

import { TICKET_FIELDS } from "../config/ticketSharePointSchema";
import type { ITicket } from "../models/ITicket";
import type { ITicketRepository } from "../models/ITicketRepository";

type ITicketListItem = Record<string, string | number | undefined>;

export default class TicketRepository extends ListRepository implements ITicketRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getById(id: number): Promise<ITicket | undefined> {
    const item = await this.getItemById<ITicketListItem>(this.getConfiguredListTitle(), id, {
      select: Object.values(TICKET_FIELDS),
    });
    return item ? this.mapTicket(item) : undefined;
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

  private mapTicket(item: ITicketListItem): ITicket {
    return {
      id: this.getRequiredNumber(item, TICKET_FIELDS.id),
      ticketNumber: this.getRequiredString(item, TICKET_FIELDS.ticketNumber),
      source: this.getChoice(item, TICKET_FIELDS.source, TICKET_SOURCES),
      status: this.getChoice(item, TICKET_FIELDS.status, TICKET_STATUSES),
      region: this.getChoice(item, TICKET_FIELDS.region, SUPPORT_REGIONS),
      summary: this.getRequiredString(item, TICKET_FIELDS.summary),
      requesterEmail: this.getRequiredString(item, TICKET_FIELDS.requesterEmail),
      severity: this.getOptionalChoice(item, TICKET_FIELDS.severity, TICKET_SEVERITIES),
      supportProjectId: this.getOptionalNumber(item, TICKET_FIELDS.supportProjectId),
      assetId: this.getOptionalNumber(item, TICKET_FIELDS.assetId),
      slaPolicyId: this.getOptionalNumber(item, TICKET_FIELDS.slaPolicyId),
      assigneeEmail: this.getOptionalString(item, TICKET_FIELDS.assigneeEmail),
      resolutionSummary: this.getOptionalString(item, TICKET_FIELDS.resolutionSummary),
      closureEvidence: this.getOptionalString(item, TICKET_FIELDS.closureEvidence),
    };
  }

  private toSharePointUpdate(changes: Partial<ITicket>): Record<string, unknown> {
    const fields: Array<[keyof ITicket, string]> = [
      ["status", TICKET_FIELDS.status],
      ["severity", TICKET_FIELDS.severity],
      ["supportProjectId", TICKET_FIELDS.supportProjectId],
      ["assetId", TICKET_FIELDS.assetId],
      ["slaPolicyId", TICKET_FIELDS.slaPolicyId],
      ["assigneeEmail", TICKET_FIELDS.assigneeEmail],
      ["resolutionSummary", TICKET_FIELDS.resolutionSummary],
      ["closureEvidence", TICKET_FIELDS.closureEvidence],
    ];

    return fields.reduce<Record<string, unknown>>((update, [property, field]) => {
      const value = changes[property];
      if (value !== undefined) update[field] = value;
      return update;
    }, {});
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
}
