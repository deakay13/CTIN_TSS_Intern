import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_SLA_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketSlaReadGateway } from "../../contracts/ITicketDependencyGateways";

export class SharePointTicketSlaReadGateway extends ListRepository implements ITicketSlaReadGateway {
  private readonly ticketRequests = new Map<number, Promise<ITicketReadModel["slaSnapshot"]>>();
  private readonly definitionRequests = new Map<number, Promise<unknown>>();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async get(ticketId: number): Promise<ITicketReadModel["slaSnapshot"]> {
    if (!ticketId || ticketId <= 0) return undefined;
    const inFlight = this.ticketRequests.get(ticketId);
    if (inFlight) return inFlight;

    const request = this.load(ticketId);
    this.ticketRequests.set(ticketId, request);
    try {
      return await request;
    } finally {
      this.ticketRequests.delete(ticketId);
    }
  }

  private async load(ticketId: number): Promise<ITicketReadModel["slaSnapshot"]> {
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) throw new Error("TSS_TICKET_SLA_LIST_TITLE is not configured.");
    const items = await this.getAllItems<any>(ENV_TSS_TICKET_SLA_LIST_TITLE, {
      select: [
        "Id",
        "TicketId/Id",
        "SLADefinitionId/Id",
        "ResponseDueAt",
        "OnsiteDueAt",
        "WorkaroundDueAt",
        "ResolutionDueAt",
        "SlaStatus",
        "ResponseMinutesActual",
        "ResolutionMinutesActual",
      ],
      expand: ["TicketId", "SLADefinitionId"],
      filter: `TicketIdId eq ${ticketId}`,
      top: 2,
    });
    if (items.length > 1) throw new Error(`Ticket #${ticketId} has more than one TSS_TicketSLA row.`);
    const item = items[0];
    if (!item) return undefined;
    const definitionId = item.SLADefinitionId?.Id || item.SLADefinitionIdId;
    if (!definitionId || !ENV_TSS_SLA_DEFINITIONS_LIST_TITLE) throw new Error(`Ticket #${ticketId} SLA row has no readable definition.`);
    const definition = await this.getDefinition(Number(definitionId));
    if (!definition) throw new Error(`SLA Definition #${definitionId} was not found.`);
    if (definition.Status !== "Published") throw new Error(`SLA Definition #${definitionId} is not Published.`);
    return {
      policyCode: this.requiredText(definition.SlaCode, "SLADefinition.SlaCode"),
      slaCodeVersion: this.requiredText(definition.SlaCodeVersion, "SLADefinition.SlaCodeVersion"),
      policyVersion: this.requiredNumber(definition.VersionSLA, "SLADefinition.VersionSLA"),
      state: this.state(item.SlaStatus),
      responseDueAt: this.date(item.ResponseDueAt),
      onsiteDueAt: this.date(item.OnsiteDueAt),
      workaroundDueAt: this.date(item.WorkaroundDueAt),
      resolutionDueAt: this.date(item.ResolutionDueAt),
    };
  }

  private async getDefinition(definitionId: number): Promise<any> {
    const inFlight = this.definitionRequests.get(definitionId);
    if (inFlight) return inFlight;

    const request = this.getItemById<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, definitionId, {
      select: ["Id", "SlaCode", "SlaCodeVersion", "VersionSLA", "Status"],
    });
    this.definitionRequests.set(definitionId, request);
    try {
      return await request;
    } finally {
      this.definitionRequests.delete(definitionId);
    }
  }

  private state(value: unknown): string {
    if (value === "On Track") return "OnTrack";
    if (value === "At Risk") return "AtRisk";
    if (value === "Warning") return "Warning";
    if (value === "Paused") return "Paused";
    if (value === "Not Started") return "NotStarted";
    if (value === "Not Configured") return "NotConfigured";
    if (value === "Breached") return "Breached";
    if (value === "Met") return "Met";
    throw new Error(`TSS_TicketSLA has invalid SlaStatus '${String(value)}'.`);
  }

  private date(value: unknown): Date | undefined {
    if (!value) return undefined;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) throw new Error(`TSS_TicketSLA contains an invalid date '${String(value)}'.`);
    return date;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== "string" || !value.trim()) throw new Error(`SLA data is missing ${field}.`);
    return value.trim();
  }

  private requiredNumber(value: unknown, field: string): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) throw new Error(`SLA data is missing ${field}.`);
    return number;
  }
}
