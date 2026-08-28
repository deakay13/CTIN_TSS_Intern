import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_SLA_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import type {
  ITicketSlaBatchReadResult,
  ITicketSlaReadGateway,
  ITicketSlaReadIssue,
} from "../../contracts/ITicketDependencyGateways";
import { ticketDiagnosticWarn } from "../../services/ticketDiagnostics";

const SLA_READ_BATCH_SIZE = 20;

export class SharePointTicketSlaReadGateway extends ListRepository implements ITicketSlaReadGateway {
  private readonly ticketRequests = new Map<number, Promise<ITicketReadModel["slaSnapshot"]>>();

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

  public async getMany(ticketIds: readonly number[]): Promise<ITicketSlaBatchReadResult> {
    const ids = Array.from(new Set(ticketIds.filter((id) => Number.isInteger(id) && id > 0)));
    const snapshots = new Map<number, NonNullable<ITicketReadModel["slaSnapshot"]>>();
    const issues = new Map<number, ITicketSlaReadIssue>();
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) throw new Error("TSS_TICKET_SLA_LIST_TITLE is not configured.");
    for (let offset = 0; offset < ids.length; offset += SLA_READ_BATCH_SIZE) {
      const batch = ids.slice(offset, offset + SLA_READ_BATCH_SIZE);
      let items: any[];
      try {
        items = await this.getAllItems<any>(ENV_TSS_TICKET_SLA_LIST_TITLE, {
          select: [...this.selectFields()],
          expand: ["TicketId", "SLADefinitionId"],
          filter: `(${batch.map((ticketId) => `TicketIdId eq ${ticketId}`).join(" or ")})`,
          top: SLA_READ_BATCH_SIZE * 2,
        });
      } catch (error) {
        const message = this.errorMessage(error);
        batch.forEach((ticketId) => issues.set(ticketId, { state: "Unavailable", message }));
        continue;
      }
      const byTicket = new Map<number, any[]>();
      items.forEach((item) => {
        const ticketId = Number(item.TicketId?.Id || item.TicketIdId);
        if (!batch.includes(ticketId)) return;
        const rows = byTicket.get(ticketId) || [];
        rows.push(item);
        byTicket.set(ticketId, rows);
      });
      const candidates = new Map<number, any>();
      byTicket.forEach((rows, ticketId) => {
        // A scope correction intentionally leaves the previous SLA relation as
        // history and appends a new active relation.  Read the latest relation
        // by SharePoint item id instead of treating that valid history as a
        // data-quality error.  Duplicate rows with the same id cannot occur in
        // SharePoint, so the highest id is the deterministic active row.
        const latest = [...rows].sort((left, right) => Number(right.Id || 0) - Number(left.Id || 0))[0];
        if (rows.length > 1) {
          ticketDiagnosticWarn("[TKT_SLA_MULTIPLE_RELATIONS_LATEST_SELECTED]", {
            ticketId,
            relationIds: rows.map((row) => row.Id),
            selectedId: latest?.Id,
          });
        }
        if (latest) candidates.set(ticketId, latest);
      });
      let definitions: ReadonlyMap<number, any>;
      try {
        definitions = await this.loadDefinitions(Array.from(candidates.values()).reduce<number[]>((result, item) => {
          try { result.push(this.definitionId(item)); } catch { /* mapped per Ticket below */ }
          return result;
        }, []));
      } catch (error) {
        const message = this.errorMessage(error);
        candidates.forEach((_item, ticketId) => issues.set(ticketId, { state: "Unavailable", message }));
        continue;
      }
      candidates.forEach((item, ticketId) => {
        try {
          const definitionId = this.definitionId(item);
          const definition = definitions.get(definitionId);
          if (!definition) throw new Error(`SLA Definition #${definitionId} was not found for Ticket #${ticketId}.`);
          snapshots.set(ticketId, this.mapSnapshot(ticketId, item, definition));
        } catch (error) {
          issues.set(ticketId, { state: "Invalid", message: this.errorMessage(error) });
        }
      });
      batch.forEach((ticketId) => {
        if (!snapshots.has(ticketId) && !issues.has(ticketId)) {
          issues.set(ticketId, {
            state: "Missing",
            message: `Ticket #${ticketId} has no TSS_TicketSLA row.`,
          });
        }
      });
    }
    return { snapshots, issues };
  }

  private async load(ticketId: number): Promise<ITicketReadModel["slaSnapshot"]> {
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) throw new Error("TSS_TICKET_SLA_LIST_TITLE is not configured.");
    const items = await this.getAllItems<any>(ENV_TSS_TICKET_SLA_LIST_TITLE, {
      select: [...this.selectFields()],
      expand: ["TicketId", "SLADefinitionId"],
      filter: `TicketIdId eq ${ticketId}`,
      top: 1,
      orderBy: [{ field: "Id", ascending: false }],
    });
    const item = items[0];
    if (!item) return undefined;
    const definitionId = this.definitionId(item);
    const definitions = await this.loadDefinitions([definitionId]);
    const definition = definitions.get(definitionId);
    if (!definition) throw new Error(`SLA Definition #${definitionId} was not found for Ticket #${ticketId}.`);
    return this.mapSnapshot(ticketId, item, definition);
  }

  private mapSnapshot(ticketId: number, item: any, definition: any): NonNullable<ITicketReadModel["slaSnapshot"]> {
    const definitionId = this.definitionId(item);
    const policyRevisionLabel = this.revisionLabel(item, definition, ticketId);
    return {
      policyCode: this.requiredText(definition.SlaCode, "SLADefinition.SlaCode"),
      policyRevisionLabel,
      policyVersion: this.compatibilityVersion(policyRevisionLabel),
      state: this.state(item.SlaStatus),
      responseDueAt: this.date(item.ResponseDueAt),
      onsiteDueAt: this.date(item.OnsiteDueAt),
      workaroundDueAt: this.date(item.WorkaroundDueAt),
      resolutionDueAt: this.date(item.ResolutionDueAt),
    };
  }

  private selectFields(): readonly string[] {
    return [
      "Id", "TicketId/Id", "SLADefinitionId/Id",
      "PolicyRevisionLabel",
      "ResponseDueAt", "OnsiteDueAt", "WorkaroundDueAt", "ResolutionDueAt", "SlaStatus",
      "ResponseMinutesActual", "ResolutionMinutesActual",
    ];
  }

  private async loadDefinitions(definitionIds: readonly number[]): Promise<ReadonlyMap<number, any>> {
    if (!ENV_TSS_SLA_DEFINITIONS_LIST_TITLE) throw new Error("TSS_SLA_DEFINITIONS_LIST_TITLE is not configured.");
    const ids = Array.from(new Set(definitionIds.filter((id) => Number.isInteger(id) && id > 0)));
    const result = new Map<number, any>();
    for (let offset = 0; offset < ids.length; offset += 50) {
      const batch = ids.slice(offset, offset + 50);
      if (!batch.length) continue;
      const definitions = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, {
        select: ["Id", "SlaCode", "OData__UIVersionString"],
        filter: `(${batch.map((id) => `Id eq ${id}`).join(" or ")})`,
        top: 50,
      });
      definitions.forEach((definition) => {
        const id = Number(definition.Id);
        if (Number.isInteger(id) && id > 0) result.set(id, definition);
      });
    }
    return result;
  }

  private definitionId(item: any): number {
    const definitionId = Number(item?.SLADefinitionId?.Id || item?.SLADefinitionIdId);
    if (!Number.isInteger(definitionId) || definitionId <= 0) {
      throw new Error("TSS_TicketSLA row has no readable SLADefinitionId.");
    }
    return definitionId;
  }

  private state(value: unknown): string {
    if (value === "Not Started") return "NotStarted";
    if (value === "On Track") return "OnTrack";
    if (value === "At Risk") return "AtRisk";
    if (value === "Warning") {
      ticketDiagnosticWarn("[TKT_SLA_LEGACY_STATUS_MAPPED] Warning is mapped to AtRisk.");
      return "AtRisk";
    }
    if (value === "Paused") {
      ticketDiagnosticWarn("[TKT_SLA_LEGACY_STATUS_MAPPED] Paused is mapped to OnTrack.");
      return "OnTrack";
    }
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

  private revisionLabel(item: any, definition: any, ticketId: number): string {
    if (typeof item.PolicyRevisionLabel === "string" &&
      item.PolicyRevisionLabel.trim()) {
      return item.PolicyRevisionLabel.trim();
    }
    ticketDiagnosticWarn(
      `[TKT_SLA_LEGACY_REVISION] Ticket #${ticketId} has no PolicyRevisionLabel; historical revision is unknown.`,
    );
    return "Legacy/Unknown";
  }

  private compatibilityVersion(revisionLabel: string): number | undefined {
    const major = Number.parseInt(revisionLabel.split(".")[0], 10);
    return Number.isInteger(major) && major > 0 ? major : undefined;
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
