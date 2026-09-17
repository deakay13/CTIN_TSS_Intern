import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_CUSTOMERS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import {
  TICKET_SEVERITIES,
  type TicketSeverity,
} from "@features/supportCore";
import type { ITicketSla } from "@features/supportSla";

interface ILookupValue {
  Id: number;
  ProjectCode?: string;
  ProjectName?: string;
  SeverityCode?: string;
  Level?: string;
  TeamCode?: string;
  EMail?: string;
}

type ISlaTicketListItem = Record<
  string,
  string | number | ILookupValue | undefined
>;

type RegionLookupResult = { region?: string; failed?: boolean };
type RegionLookupCache = Map<string, Promise<RegionLookupResult>>;

export interface ISlaTicketRecord {
  id: number;
  ticketCode: string;
  projectId: number;
  projectCode?: string;
  projectName?: string;
  /** Region of the ticket's project/customer, independent of its assigned team. */
  region?: string;
  severity: TicketSeverity;
  status: string;
  assignedTeamId?: number;
  assignedTeamCode?: string;
  primaryAssigneeEmail?: string;
  /** Email of the SharePoint Created By user (Author) who opened the ticket. */
  createdByEmail?: string;
  createdAt: Date;
  sla?: ITicketSla;
  firstResponseAt?: Date;
  onsiteAt?: Date;
  workaroundAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
}

export interface ISlaTicketReader {
  getAll(): Promise<readonly ISlaTicketRecord[]>;
  getPage?(request?: {
    pageSize?: number;
    continuationToken?: string;
  }): Promise<{ items: readonly ISlaTicketRecord[]; continuationToken?: string }>;
  getById(ticketId: number): Promise<ISlaTicketRecord | undefined>;
  updateSla(
    ticketId: number,
    sla: ITicketSla,
    actuals?: {
      firstResponseAt?: Date;
      onsiteAt?: Date;
      workaroundAt?: Date;
      resolvedAt?: Date;
      closedAt?: Date;
    },
  ): Promise<void>;
  /** Runtime adapter used when an approved SLA pause changes Ticket workflow state. */
  updateStatus?(ticketId: number, status: "Waiting" | "InProgress", waitingReason?: string, expectedStatus?: string): Promise<void>;
}

const FIELDS = {
  id: "Id",
  ticketCode: "TicketCode",
  scopeResolutionState: "ScopeResolutionState",
  project: "ProjectId",
  customer: "CustomerId",
  severity: "SeverityId",
  status: "Status",
  assignedTeam: "AssignedTeamId",
  primaryAssignee: "PrimaryAssignee",
  createdBy: "Author",
  slaSnapshot: "SlaSnapshotJson",
  projectSnapshot: "ProjectSnapshotJson",
  customerSnapshot: "CustomerSnapshotJson",
  firstResponse: "FirstResponseAt",
  onsite: "OnsiteAt",
  workaround: "WorkaroundAt",
  resolved: "ResolvedAt",
  closed: "ClosedAt",
  created: "Created",
} as const;

/**
 * Minimal Ticket projection used by the SLA runtime.
 * Field names are based on the live TSS_Tickets schema and intentionally do
 * not reuse the legacy Ticket repository projection.
 */
export default class SharePointSlaTicketReader
extends ListRepository
implements ISlaTicketReader {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<readonly ISlaTicketRecord[]> {
    let continuationToken: string | undefined;
    const result: ISlaTicketRecord[] = [];
    do {
      const page = await this.getPage({ pageSize: 100, continuationToken });
      result.push(...page.items);
      continuationToken = page.continuationToken;
    } while (continuationToken);
    return result;
  }

  public async getPage(request: {
    pageSize?: number;
    continuationToken?: string;
  } = {}): Promise<{ items: readonly ISlaTicketRecord[]; continuationToken?: string }> {
    const result = request.continuationToken
      ? await this.getItemsByUrl<ISlaTicketListItem>(request.continuationToken)
      : await this.getItems<ISlaTicketListItem>(this.listTitle(), {
        select: this.selectFields(),
        expand: [FIELDS.project, FIELDS.customer, FIELDS.severity, FIELDS.assignedTeam, FIELDS.primaryAssignee, FIELDS.createdBy],
        orderBy: [{ field: FIELDS.created, ascending: false }],
        top: Math.min(100, Math.max(1, request.pageSize || 20)),
      });
    const items = result.items;
    const mapped: ISlaTicketRecord[] = [];
    const regionCache: RegionLookupCache = new Map();
    // Batch the page's catalog reads instead of issuing one request per ticket.
    await Promise.all([
      this.primeRegionCache(ENV_TSS_PROJECTS_LIST_TITLE, items.map((item) => this.optionalLookup(item, FIELDS.project)?.Id), regionCache),
      this.primeRegionCache(ENV_TSS_CUSTOMERS_LIST_TITLE, items.map((item) => this.optionalLookup(item, FIELDS.customer)?.Id), regionCache),
    ]);
    for (const item of items) {
      try {
        const mappedTicket = await this.map(item, regionCache);
        if (mappedTicket) mapped.push(mappedTicket);
      } catch (caught) {
        // A legacy/orphaned lookup must not hide every valid Ticket SLA row.
        // Keep the malformed ticket visible in diagnostics for data cleanup.
        console.warn("Ignoring invalid Ticket row while loading SLA events.", {
          id: item[FIELDS.id],
          ticketCode: item[FIELDS.ticketCode],
          error: caught,
        });
      }
    }
    return { items: mapped, continuationToken: result.nextLink };
  }

  public async getById(ticketId: number): Promise<ISlaTicketRecord | undefined> {
    const item = await this.getItemById<ISlaTicketListItem>(this.listTitle(), ticketId, {
      select: this.selectFields(),
      expand: [FIELDS.project, FIELDS.customer, FIELDS.severity, FIELDS.assignedTeam, FIELDS.primaryAssignee, FIELDS.createdBy],
    });
    return item ? this.map(item) : undefined;
  }

  public async updateSla(
    ticketId: number,
    sla: ITicketSla,
    actuals?: {
      firstResponseAt?: Date;
      onsiteAt?: Date;
      workaroundAt?: Date;
      resolvedAt?: Date;
      closedAt?: Date;
    },
  ): Promise<void> {
    await this.updateItem(this.listTitle(), ticketId, {
      [FIELDS.slaSnapshot]: JSON.stringify(sla),
      [FIELDS.firstResponse]: actuals?.firstResponseAt?.toISOString(),
      [FIELDS.onsite]: actuals?.onsiteAt?.toISOString(),
      [FIELDS.workaround]: actuals?.workaroundAt?.toISOString(),
      [FIELDS.resolved]: actuals?.resolvedAt?.toISOString(),
      [FIELDS.closed]: actuals?.closedAt?.toISOString(),
    });
  }

  public async updateStatus(
    ticketId: number,
    status: "Waiting" | "InProgress",
    waitingReason?: string,
    expectedStatus?: string,
  ): Promise<void> {
    const item = await this.getItemById<Record<string, unknown>>(this.listTitle(), ticketId, { select: ["Id", FIELDS.status] });
    const sourceStatus = status === "Waiting" ? "InProgress" : "Waiting";
    if (!item || item[FIELDS.status] !== (expectedStatus || sourceStatus) || item[FIELDS.status] !== sourceStatus) {
      throw new Error("ConcurrencyConflict: Ticket không còn ở trạng thái cho phép đồng bộ tạm dừng SLA.");
    }
    const metadata = item.__metadata as { etag?: string } | undefined;
    const etag = metadata?.etag || item["@odata.etag"] || item["odata.etag"];
    if (typeof etag !== "string" || !etag || etag === "*") throw new Error("Ticket ETag is required for SLA status synchronization.");
    const entityType = await this.ensureListItemEntityType(this.listTitle());
    const response = await fetchWithRetryAndTimeout(this.context.spHttpClient,
      this.buildListItemEndpoint(this.listTitle(), ticketId), "POST", {
        headers: {
          Accept: "application/json;odata=verbose", "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0", "IF-MATCH": etag, "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({ __metadata: { type: entityType }, [FIELDS.status]: status,
          WaitingReason: status === "Waiting" ? waitingReason : null }),
      });
    if (response.status === 412) throw new Error("ConcurrencyConflict: Ticket đã thay đổi trong khi đồng bộ SLA.");
    if (!response.ok) throw new Error(`SLA Ticket status update failed (${response.status}).`);
  }

  private async map(
    item: ISlaTicketListItem,
    regionCache: RegionLookupCache = new Map(),
  ): Promise<ISlaTicketRecord | undefined> {
    // Out-of-scope Tickets intentionally do not carry Customer/Project/Device
    // lookups.  They still have a valid global SLA and must be readable by the
    // SLA lifecycle when TKT records FirstResponse or another milestone. Keep
    // the normal Ticket path strict so a malformed in-scope lookup remains a
    // visible data-quality error.
    const project = this.isOutOfScope(item[FIELDS.scopeResolutionState])
      ? this.optionalLookup(item, FIELDS.project)
      : this.lookup(item, FIELDS.project);
    const severity = this.lookup(item, FIELDS.severity);
    const assignedTeam = this.optionalLookup(item, FIELDS.assignedTeam);
    const primaryAssignee = this.optionalLookup(item, FIELDS.primaryAssignee);
    const ticketCode = this.requiredString(item, FIELDS.ticketCode);
    const severityLevel = this.lookupLevel(severity);
    if (!severityLevel) {
      console.warn(`Ticket '${ticketCode}' has an invalid SeverityId lookup.`);
      return undefined;
    }

    return {
      id: this.requiredNumber(item, FIELDS.id),
      ticketCode,
      // `0` is the existing SLA-domain sentinel for a Ticket without a
      // project. It is never used for an in-scope Ticket because that path
      // still requires a valid ProjectId lookup above.
      projectId: project?.Id || 0,
      projectCode: project?.ProjectCode,
      // TSS_Tickets.ProjectId points to TSS_Projects.ProjectCode; the lookup
      // does not expose ProjectName in the live SharePoint schema.
      projectName: project?.ProjectName || project?.ProjectCode,
      region: await this.ticketRegion(item, project?.Id, regionCache),
      severity: severityLevel,
      status: this.requiredString(item, FIELDS.status),
      assignedTeamId: assignedTeam?.Id,
      assignedTeamCode: assignedTeam?.TeamCode,
      primaryAssigneeEmail: primaryAssignee?.EMail,
      createdByEmail: this.optionalLookup(item, FIELDS.createdBy)?.EMail,
      createdAt: this.date(item[FIELDS.created], FIELDS.created),
      sla: this.parseSlaSnapshot(item[FIELDS.slaSnapshot]),
      firstResponseAt: this.optionalDate(item[FIELDS.firstResponse], FIELDS.firstResponse),
      onsiteAt: this.optionalDate(item[FIELDS.onsite], FIELDS.onsite),
      workaroundAt: this.optionalDate(item[FIELDS.workaround], FIELDS.workaround),
      resolvedAt: this.optionalDate(item[FIELDS.resolved], FIELDS.resolved),
      closedAt: this.optionalDate(item[FIELDS.closed], FIELDS.closed),
    };
  }

  private selectFields(): string[] {
    return [
      FIELDS.id,
      FIELDS.ticketCode,
      FIELDS.scopeResolutionState,
      `${FIELDS.project}/Id`,
      `${FIELDS.customer}/Id`,
      `${FIELDS.project}/ProjectCode`,
      `${FIELDS.severity}/Id`,
      `${FIELDS.severity}/SeverityCode`,
      `${FIELDS.severity}/Level`,
      `${FIELDS.assignedTeam}/Id`,
      `${FIELDS.assignedTeam}/TeamCode`,
      `${FIELDS.primaryAssignee}/Id`,
      `${FIELDS.primaryAssignee}/EMail`,
      `${FIELDS.createdBy}/EMail`,
      FIELDS.status,
      FIELDS.slaSnapshot,
      FIELDS.projectSnapshot,
      FIELDS.customerSnapshot,
      FIELDS.firstResponse,
      FIELDS.onsite,
      FIELDS.workaround,
      FIELDS.resolved,
      FIELDS.closed,
      FIELDS.created,
    ];
  }

  private async ticketRegion(
    item: ISlaTicketListItem,
    projectId: number | undefined,
    cache: RegionLookupCache,
  ): Promise<string | undefined> {
    // Current ticket snapshots contain id/code/name only. Use the ticket's
    // actual catalog records for legacy snapshots, never the assigned team.
    try {
      const projectRegion = this.snapshotRegion(item[FIELDS.projectSnapshot])
        || await this.catalogRegion(ENV_TSS_PROJECTS_LIST_TITLE, projectId, cache);
      if (projectRegion) return projectRegion;
      return this.snapshotRegion(item[FIELDS.customerSnapshot])
        || await this.catalogRegion(ENV_TSS_CUSTOMERS_LIST_TITLE, this.optionalLookup(item, FIELDS.customer)?.Id, cache);
    } catch {
      // An unavailable project is not proof it has no region. Do not fall
      // through to a broader customer scope when the project read failed.
      return undefined;
    }
  }

  private async catalogRegion(
    listTitle: string,
    id: number | undefined,
    cache: RegionLookupCache,
  ): Promise<string | undefined> {
    if (!listTitle || !id || !Number.isInteger(id) || id < 1) return undefined;
    const key = `${listTitle}:${id}`;
    if (!cache.has(key)) {
      cache.set(key, this.getItemById<Record<string, unknown>>(listTitle, id, { select: ["Id", "Region"] })
        .then((row): RegionLookupResult => row
          ? { region: typeof row.Region === "string" ? row.Region.trim() || undefined : undefined }
          : { failed: true })
        .catch((): RegionLookupResult => ({ failed: true })));
    }
    const result = await cache.get(key)!;
    if (result.failed) throw new Error('Cannot verify ticket region.');
    return result.region;
  }

  private async primeRegionCache(listTitle: string, rawIds: readonly (number | undefined)[], cache: RegionLookupCache): Promise<void> {
    const ids = Array.from(new Set(rawIds.filter((id): id is number => Boolean(id && Number.isInteger(id) && id > 0))));
    if (!listTitle || ids.length === 0) return;
    // Also bound continuation pages supplied by callers, not only our default page size.
    for (let offset = 0; offset < ids.length; offset += 100) {
      const batch = ids.slice(offset, offset + 100);
      try {
        const rows = await this.getAllItems<Record<string, unknown>>(listTitle, {
          select: ['Id', 'Region'], filter: batch.map((id) => `Id eq ${id}`).join(' or '), top: 100,
        });
        batch.forEach((id) => {
          const row = rows.find((candidate) => candidate.Id === id);
          cache.set(`${listTitle}:${id}`, Promise.resolve(row
            ? { region: typeof row.Region === 'string' ? row.Region.trim() || undefined : undefined }
            : { failed: true }));
        });
      } catch {
        batch.forEach((id) => cache.set(`${listTitle}:${id}`, Promise.resolve({ failed: true })));
      }
    }
  }

  private snapshotRegion(value: ISlaTicketListItem[string]): string | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;
    try {
      const parsed = this.parseJsonNote(value) as { region?: unknown } | null;
      return parsed && typeof parsed.region === "string" ? parsed.region.trim() || undefined : undefined;
    } catch {
      return undefined;
    }
  }

  /** Malformed SLA snapshots do not hide otherwise valid ticket rows. */
  private parseSlaSnapshot(value: ISlaTicketListItem[string]): ITicketSla | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;
    try {
      const parsed = this.parseJsonNote(value) as Partial<ITicketSla>;
      if (!parsed || typeof parsed !== "object" || !parsed.policy || !parsed.clocks) {
        throw new Error("snapshot structure is invalid");
      }
      const startedAt = this.dateValue(parsed.startedAt, FIELDS.slaSnapshot);
      const clocks = Object.keys(parsed.clocks).reduce<ITicketSla["clocks"]>((result, key) => {
        const candidate = parsed.clocks?.[key as keyof ITicketSla["clocks"]];
        if (!candidate) return result;
        result[key as keyof ITicketSla["clocks"]] = {
          ...candidate,
          dueAt: this.dateValue(candidate.dueAt, FIELDS.slaSnapshot),
          clock: {
            ...candidate.clock,
            startedAt: this.dateValue(candidate.clock.startedAt, FIELDS.slaSnapshot),
            pausedAt: candidate.clock.pausedAt
              ? this.dateValue(candidate.clock.pausedAt, FIELDS.slaSnapshot)
              : undefined,
          },
        };
        return result;
      }, {});
      return { ...parsed, startedAt, clocks } as ITicketSla;
    } catch (caught) {
      console.warn("Ignoring malformed Ticket SLA snapshot; the Ticket row remains visible.", {
        field: FIELDS.slaSnapshot,
        error: caught,
      });
      return undefined;
    }
  }

  /**
   * SharePoint Note fields configured with enhanced rich text can return the
   * stored JSON wrapped in an ExternalClass `<div>` and HTML entities. Keep
   * the field as a Note (the live schema) but accept both the plain JSON form
   * and that rich-text representation when rebuilding the Ticket snapshot.
   */
  private parseJsonNote(value: string): unknown {
    const candidates = [
      value.trim(),
      value
        .replace(/<[^>]*>/g, "")
        .replace(/&quot;/g, '"')
        .replace(/&#34;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .trim(),
    ];
    for (const candidate of candidates) {
      try {
        let parsed: unknown = JSON.parse(candidate);
        // A few legacy Note values were saved as a JSON string containing the
        // actual snapshot JSON. Unwrap that representation before validation.
        for (let depth = 0; depth < 2 && typeof parsed === "string"; depth += 1) {
          parsed = JSON.parse(parsed);
        }
        return parsed;
      } catch (_error) {
        // Try the next representation. Some SharePoint renderers leave
        // whitespace/text around the JSON after removing the HTML wrapper.
        const start = candidate.indexOf("{");
        const end = candidate.lastIndexOf("}");
        if (start >= 0 && end > start) {
          try {
            return JSON.parse(candidate.slice(start, end + 1));
          } catch (_nestedError) {
            // Continue and report one useful error to the caller.
          }
        }
      }
    }
    throw new Error("SlaSnapshotJson is not valid JSON.");
  }

  private lookup(item: ISlaTicketListItem, field: string): ILookupValue {
    const value = item[field];
    if (!value || typeof value !== "object" || !Number.isInteger(value.Id)) {
      throw new Error(`Ticket has an invalid ${field} lookup.`);
    }
    return value;
  }

  private isOutOfScope(value: ISlaTicketListItem[string]): boolean {
    return typeof value === "string"
      && value.replace(/\s+/g, "").toLocaleLowerCase() === "outofscope";
  }

  private optionalLookup(item: ISlaTicketListItem, field: string): ILookupValue | undefined {
    const value = item[field];
    return value && typeof value === "object" && Number.isInteger(value.Id)
      ? value
      : undefined;
  }

  private lookupLevel(value: ILookupValue): TicketSeverity | undefined {
    const candidate = value.Level || value.SeverityCode;
    return typeof candidate === "string" &&
      TICKET_SEVERITIES.indexOf(candidate as TicketSeverity) >= 0
      ? candidate as TicketSeverity
      : undefined;
  }

  private requiredNumber(item: ISlaTicketListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") throw new Error(`Ticket field '${field}' is required.`);
    return value;
  }

  private requiredString(item: ISlaTicketListItem, field: string): string {
    const value = item[field];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Ticket field '${field}' is required.`);
    }
    return value;
  }

  private date(value: ISlaTicketListItem[string], field: string): Date {
    return this.dateValue(value, field, true);
  }

  private optionalDate(value: ISlaTicketListItem[string], field: string): Date | undefined {
    if (value === undefined || value === null || value === "") return undefined;
    try {
      return this.dateValue(value, field);
    } catch (caught) {
      console.warn(`Ticket field '${field}' contains an invalid date; ignoring it.`, caught);
      return undefined;
    }
  }

  private dateValue(value: unknown, field: string, required = false): Date {
    if (value instanceof Date) return value;
    if (typeof value !== "string" || !value.trim()) {
      if (required) throw new Error(`Ticket field '${field}' is required.`);
      throw new Error(`Ticket field '${field}' contains a missing date.`);
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) throw new Error(`Ticket field '${field}' is invalid.`);
    return parsed;
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) {
      throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_TICKETS_LIST_TITLE;
  }
}
