import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { EffectiveDataScopeExpression } from "@features/supportAccess/domain/models";

import { TICKET_FIELDS } from "../../config/ticketSharePointSchema";
import type { ITicketActor, ITicketQueryInput, ITicketQueryPage, ITicketReadModel, ITicketQueueCountResult, TktStatus } from "../../contracts/ITicketContracts";
import type { IAuthorizedTicketQueryGateway } from "../../contracts/ITicketDependencyGateways";
import {
  TICKET_PERMISSION_ACTION_CODES,
  hasAllTicketRegionScope,
} from "../../contracts/TicketAuthorization";
import { mapSharePointTicket, mapSharePointTicketsPartially, STANDARD_TICKET_SELECT_FIELDS, TICKET_EXPAND_FIELDS, type ITicketMappingFailure, type TicketListItem } from "./TicketSharePointMapper";
import { SharePointTicketAccessGateway } from "./SharePointTicketAccessGateway";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";

const MAX_SCOPE_VALUES_PER_FILTER = 50;
const MAX_PAGE_SIZE = 100;
const COUNT_PAGE_SIZE = 500;
const COUNT_CACHE_TTL_MS = 60_000;
const SLA_CURSOR_PREFIX = "tkt-sla-risk:";
const QUEUE_CURSOR_PREFIX = "tkt-ticket-page:";

interface ISlaRiskCursor {
  readonly phase: number;
  readonly nextLink?: string;
  readonly pendingTicketIds: readonly number[];
}

interface ITicketQueueCursor {
  readonly nextLink?: string;
  readonly pendingTicketIds: readonly number[];
}

/**
 * Ticket read adapter. It intentionally owns OData construction so that a
 * resource outside ticket.read scope is never returned to TicketQueryService.
 */
export class SharePointAuthorizedTicketQueryGateway
extends ListRepository
implements IAuthorizedTicketQueryGateway {
  private readonly participants: SharePointTicketParticipantRepository;
  private readonly inFlight = new Map<string, Promise<ITicketQueryPage>>();
  private readonly countCache = new Map<string, { expiresAt: number; value: ITicketQueueCountResult }>();

  public constructor(
    context: WebPartContext,
    private readonly access: SharePointTicketAccessGateway,
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.participants = new SharePointTicketParticipantRepository(context);
  }

  public async getReadableById(actor: ITicketActor, ticketId: number): Promise<ITicketReadModel | undefined> {
    if (!Number.isInteger(ticketId) || ticketId <= 0) return undefined;
    const scope = await this.readScope(actor);
    if (!scope) return undefined;
    const authorizationFilter = await this.authorizationFilter(scope, actor.email);
    if (!authorizationFilter) return undefined;
    const result = await this.getItems<TicketListItem>(this.listTitle(), {
      select: [...this.detailSelect()],
      expand: TICKET_EXPAND_FIELDS.slice(),
      filter: `(${TICKET_FIELDS.id} eq ${ticketId}) and (${authorizationFilter})`,
      top: 1,
    });
    return result.items[0] ? mapSharePointTicket(result.items[0]) : undefined;
  }

  public async listReadablePage(actor: ITicketActor, input: ITicketQueryInput = {}): Promise<ITicketQueryPage> {
    const scope = await this.readScope(actor);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, input.pageSize || 10));
    const page = Math.max(1, input.page || 1);
    if (!scope) return { items: [], page, pageSize, hasNextPage: false };

    const key = this.queryKey(actor.email, scope, input);
    const current = this.inFlight.get(key);
    if (current) return current;
    const request = this.loadPage(scope, actor.email, input, page, pageSize);
    this.inFlight.set(key, request);
    try {
      return await request;
    } finally {
      if (this.inFlight.get(key) === request) this.inFlight.delete(key);
    }
  }

  public async getReadableQueueCounts(
    actor: ITicketActor,
    input: ITicketQueryInput = {},
    forceRefresh = false,
  ): Promise<ITicketQueueCountResult> {
    const scope = await this.readScope(actor);
    if (!scope) return this.emptyCounts();
    const key = this.queryKey(actor.email, scope, { ...input, continuationToken: undefined, page: undefined, pageSize: undefined });
    if (!forceRefresh) {
      const cached = this.countCache.get(key);
      if (cached && cached.expiresAt > Date.now()) {
        console.info("[TKT_COUNT_PERFORMANCE]", JSON.stringify({ cacheHit: true, durationMs: 0 }));
        return cached.value;
      }
    }
    const startedAt = Date.now();
    const authorizationFilter = await this.authorizationFilter(scope, actor.email);
    if (!authorizationFilter) return this.emptyCounts();
    const businessFilter = this.businessFilter(input);
    const filter = businessFilter ? `(${authorizationFilter}) and (${businessFilter})` : authorizationFilter;
    const rows: Array<Record<string, unknown>> = [];
    const visited = new Set<string>();
    const countSelect = [
      TICKET_FIELDS.id,
      TICKET_FIELDS.ticketNumber,
      TICKET_FIELDS.subject,
      TICKET_FIELDS.source,
      TICKET_FIELDS.status,
      TICKET_FIELDS.waitingReason,
      TICKET_FIELDS.approvalStatus,
      TICKET_FIELDS.customerLookupId,
      TICKET_FIELDS.projectLookupId,
      TICKET_FIELDS.requesterEmail,
      `${TICKET_FIELDS.primaryAssignee}/EMail`,
      TICKET_FIELDS.createdAt,
    ];
    let page = await this.getItems<Record<string, unknown>>(this.listTitle(), {
      select: countSelect,
      expand: [TICKET_FIELDS.primaryAssignee],
      filter,
      top: COUNT_PAGE_SIZE,
    });
    let requestCount = 1;
    while (true) {
      rows.push(...page.items);
      if (!page.nextLink) break;
      if (visited.has(page.nextLink)) throw new Error("TKT_COUNT_CONTINUATION_REPEATED");
      visited.add(page.nextLink);
      page = await this.getItemsByUrl<Record<string, unknown>>(page.nextLink);
      requestCount += 1;
    }
    const countValidation = this.validateCountRows(rows);
    this.logDataQualityIssues("counts", countValidation.failures);
    const validRows = countValidation.items;
    const riskByTicket = await this.loadRiskStates(validRows.map((row) => Number(row[TICKET_FIELDS.id])));
    const effectiveRows = input.slaState
      ? validRows.filter((row) => {
          const state = riskByTicket.get(Number(row[TICKET_FIELDS.id]));
          if (input.slaState === "Risk") return state === "AtRisk" || state === "Breached";
          return state === input.slaState;
        })
      : validRows;
    const email = actor.email.trim().toLowerCase();
    const statusOf = (row: Record<string, unknown>): string => String(row[TICKET_FIELDS.status] || "");
    const result: ITicketQueueCountResult = {
      myTickets: effectiveRows.filter((row) => String(row[TICKET_FIELDS.requesterEmail] || "").toLowerCase() === email
        || String((row[TICKET_FIELDS.primaryAssignee] as { EMail?: unknown } | undefined)?.EMail || "").toLowerCase() === email).length,
      teamQueue: effectiveRows.filter((row) => statusOf(row) !== "Closed" && statusOf(row) !== "Cancelled").length,
      slaRisk: effectiveRows.filter((row) => { const state = riskByTicket.get(Number(row[TICKET_FIELDS.id])); return state === "AtRisk" || state === "Breached"; }).length,
      pendingApproval: effectiveRows.filter((row) => statusOf(row) === "PendingApproval").length,
      all: effectiveRows.length,
      total: effectiveRows.length,
      newItems: effectiveRows.filter((row) => statusOf(row) === "New" || statusOf(row) === "Triage").length,
      inProgress: effectiveRows.filter((row) => statusOf(row) === "Assigned" || statusOf(row) === "InProgress").length,
      atRisk: effectiveRows.filter((row) => riskByTicket.get(Number(row[TICKET_FIELDS.id])) === "AtRisk").length,
      breached: effectiveRows.filter((row) => riskByTicket.get(Number(row[TICKET_FIELDS.id])) === "Breached").length,
    };
    this.countCache.set(key, { expiresAt: Date.now() + COUNT_CACHE_TTL_MS, value: result });
    console.info("[TKT_COUNT_PERFORMANCE]", JSON.stringify({
      cacheHit: false,
      durationMs: Date.now() - startedAt,
      requestCount,
      readableTicketCount: effectiveRows.length,
    }));
    return result;
  }

  private async loadPage(
    scope: EffectiveDataScopeExpression,
    actorEmail: string,
    input: ITicketQueryInput,
    page: number,
    pageSize: number,
  ): Promise<ITicketQueryPage> {
    const authorizationFilter = await this.authorizationFilter(scope, actorEmail);
    if (!authorizationFilter) return { items: [], page, pageSize, hasNextPage: false };
    const businessFilter = this.businessFilter(input);
    const filter = businessFilter ? `(${authorizationFilter}) and (${businessFilter})` : authorizationFilter;
    const startedAt = Date.now();
    if (input.slaState === "Risk" || input.slaState === "AtRisk" || input.slaState === "Breached" || input.slaState === "OnTrack") {
      return this.loadSlaRiskPage(authorizationFilter, input, page, pageSize, startedAt);
    }
    let cursor = input.continuationToken
      ? this.decodeQueueCursor(input.continuationToken)
      : { pendingTicketIds: [] };
    const selected: ITicketReadModel[] = [];
    const failures: ITicketMappingFailure[] = [];
    const visitedLinks = new Set<string>();
    let requestCount = 0;

    if (cursor.pendingTicketIds.length > 0) {
      const pending = await this.loadReadableTicketsByIds(cursor.pendingTicketIds, authorizationFilter, input);
      const remainingSlots = pageSize - selected.length;
      selected.push(...pending.slice(0, remainingSlots));
      cursor = {
        nextLink: cursor.nextLink,
        pendingTicketIds: pending.slice(remainingSlots).map((ticket) => ticket.id),
      };
    }

    let shouldLoadInitialPage = !input.continuationToken;
    while (selected.length < pageSize && (shouldLoadInitialPage || cursor.nextLink)) {
      const currentLink = cursor.nextLink;
      const result = shouldLoadInitialPage
        ? await this.getItems<TicketListItem>(this.listTitle(), {
            select: [...this.queueSelect()],
            expand: [...this.queueExpand()],
            filter,
            orderBy: [{ field: TICKET_FIELDS.id, ascending: false }],
            top: MAX_PAGE_SIZE,
          })
        : await this.getItemsByUrl<TicketListItem>(currentLink!);
      requestCount += 1;
      shouldLoadInitialPage = false;
      if (currentLink && result.nextLink === currentLink) throw new Error("TKT_QUERY_CONTINUATION_REPEATED");
      if (result.nextLink) {
        if (visitedLinks.has(result.nextLink)) throw new Error("TKT_QUERY_CONTINUATION_REPEATED");
        visitedLinks.add(result.nextLink);
      }

      const mapped = mapSharePointTicketsPartially(result.items);
      failures.push(...mapped.failures);
      const remainingSlots = pageSize - selected.length;
      selected.push(...mapped.items.slice(0, remainingSlots));
      cursor = {
        nextLink: result.nextLink,
        pendingTicketIds: mapped.items.slice(remainingSlots).map((ticket) => ticket.id),
      };
      if (cursor.pendingTicketIds.length > 0) break;
    }

    this.logDataQualityIssues("queue", failures);
    const hasNextPage = cursor.pendingTicketIds.length > 0 || Boolean(cursor.nextLink);
    console.info("[TKT_QUERY_PERFORMANCE]", JSON.stringify({
      durationMs: Date.now() - startedAt,
      projection: "queue",
      cacheHit: false,
      sharePointRequestCount: requestCount,
      scopeBranches: 1,
      renderedItemCount: selected.length,
      skippedInvalidItemCount: failures.length,
    }));
    return {
      items: selected,
      page,
      pageSize,
      hasNextPage,
      continuationToken: hasNextPage
        ? cursor.pendingTicketIds.length > 0 ? this.encodeQueueCursor(cursor) : cursor.nextLink
        : undefined,
      dataQualityIssueCount: failures.length || undefined,
    };
  }

  private async loadSlaRiskPage(
    authorizationFilter: string,
    input: ITicketQueryInput,
    page: number,
    pageSize: number,
    startedAt: number,
  ): Promise<ITicketQueryPage> {
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) throw new Error("TSS_TICKET_SLA_LIST_TITLE is not configured.");
    const phases = input.slaState === "Breached"
      ? ["Breached"]
      : input.slaState === "AtRisk"
        ? ["At Risk"]
        : input.slaState === "OnTrack"
          ? ["On Track"]
          : ["Breached", "At Risk"];
    let cursor = input.continuationToken ? this.decodeSlaCursor(input.continuationToken) : { phase: 0, pendingTicketIds: [] };
    const selected: ITicketReadModel[] = [];
    const visitedLinks = new Set<string>();
    let requestCount = 0;

    while (selected.length < pageSize && cursor.phase < phases.length) {
      let candidateIds = [...cursor.pendingTicketIds];
      let nextLink = cursor.nextLink;
      if (candidateIds.length === 0) {
        const slaPage = nextLink
          ? await this.getItemsByUrl<Record<string, unknown>>(nextLink)
          : await this.getItems<Record<string, unknown>>(ENV_TSS_TICKET_SLA_LIST_TITLE, {
              select: ["Id", "TicketId/Id", "SlaStatus", "ResolutionDueAt"],
              expand: ["TicketId"],
              filter: `SlaStatus eq ${this.quote(phases[cursor.phase])}`,
              orderBy: [{ field: "ResolutionDueAt", ascending: true }, { field: "Id", ascending: true }],
              top: Math.min(100, Math.max(20, pageSize * 2)),
            });
        requestCount += 1;
        if (slaPage.nextLink) {
          if (visitedLinks.has(slaPage.nextLink)) throw new Error("TKT_SLA_RISK_CONTINUATION_REPEATED");
          visitedLinks.add(slaPage.nextLink);
        }
        candidateIds = Array.from(new Set(slaPage.items
          .map((item) => Number((item.TicketId as { Id?: unknown } | undefined)?.Id))
          .filter((id) => Number.isInteger(id) && id > 0)));
        nextLink = slaPage.nextLink;
        if (candidateIds.length === 0 && !nextLink) {
          cursor = { phase: cursor.phase + 1, pendingTicketIds: [] };
          continue;
        }
      }

      const readable = await this.loadReadableTicketsByIds(candidateIds, authorizationFilter, input);
      requestCount += Math.ceil(candidateIds.length / MAX_SCOPE_VALUES_PER_FILTER);
      const authoritativeState = phases[cursor.phase] === "Breached"
        ? "Breached"
        : phases[cursor.phase] === "At Risk"
          ? "AtRisk"
          : "OnTrack";
      const readableWithSla = readable.map((ticket) => ({
        ...ticket,
        slaSnapshot: { ...ticket.slaSnapshot, state: authoritativeState },
      }));
      const remainingSlots = pageSize - selected.length;
      selected.push(...readableWithSla.slice(0, remainingSlots));
      const pendingTicketIds = readableWithSla.slice(remainingSlots).map((item) => item.id);
      if (pendingTicketIds.length > 0) {
        cursor = { phase: cursor.phase, nextLink, pendingTicketIds };
      } else if (nextLink) {
        cursor = { phase: cursor.phase, nextLink, pendingTicketIds: [] };
      } else {
        cursor = { phase: cursor.phase + 1, pendingTicketIds: [] };
      }
    }

    const hasNextPage = cursor.pendingTicketIds.length > 0 || Boolean(cursor.nextLink) || cursor.phase < phases.length;
    console.info("[TKT_QUERY_PERFORMANCE]", JSON.stringify({
      durationMs: Date.now() - startedAt,
      projection: "sla-risk-queue",
      cacheHit: false,
      sharePointRequestCount: requestCount,
      scopeBranches: 1,
      renderedItemCount: selected.length,
    }));
    return {
      items: selected,
      page,
      pageSize,
      hasNextPage,
      continuationToken: hasNextPage ? this.encodeSlaCursor(cursor) : undefined,
    };
  }

  private async readScope(actor: ITicketActor): Promise<EffectiveDataScopeExpression | undefined> {
    if (!actor.email.trim()) return undefined;
    const runtime = await this.access.getRuntimeAccess(actor.email);
    const decision = runtime.snapshot.decisions[TICKET_PERMISSION_ACTION_CODES.read];
    return decision?.allowed && decision.issues.length === 0 ? decision.effectiveScope : undefined;
  }

  private async loadReadableTicketsByIds(
    ticketIds: readonly number[],
    authorizationFilter: string,
    input: ITicketQueryInput,
  ): Promise<readonly ITicketReadModel[]> {
    const byId = new Map<number, ITicketReadModel>();
    const businessFilter = this.businessFilter({ ...input, slaState: undefined, continuationToken: undefined });
    for (let offset = 0; offset < ticketIds.length; offset += MAX_SCOPE_VALUES_PER_FILTER) {
      const batch = ticketIds.slice(offset, offset + MAX_SCOPE_VALUES_PER_FILTER);
      if (!batch.length) continue;
      const idFilter = batch.length === 1
        ? `${TICKET_FIELDS.id} eq ${batch[0]}`
        : `(${batch.map((id) => `${TICKET_FIELDS.id} eq ${id}`).join(" or ")})`;
      const clauses = [authorizationFilter, businessFilter, idFilter].filter((value): value is string => Boolean(value));
      const result = await this.getItems<TicketListItem>(this.listTitle(), {
        select: [...this.queueSelect()],
        expand: [...this.queueExpand()],
        filter: clauses.map((clause) => `(${clause})`).join(" and "),
        top: batch.length,
      });
      const mapped = mapSharePointTicketsPartially(result.items);
      this.logDataQualityIssues("sla-risk-queue", mapped.failures);
      mapped.items.forEach((ticket) => byId.set(ticket.id, ticket));
    }
    return ticketIds.map((id) => byId.get(id)).filter((ticket): ticket is ITicketReadModel => Boolean(ticket));
  }

  private encodeSlaCursor(cursor: ISlaRiskCursor): string {
    return `${SLA_CURSOR_PREFIX}${encodeURIComponent(JSON.stringify(cursor))}`;
  }

  private encodeQueueCursor(cursor: ITicketQueueCursor): string {
    return `${QUEUE_CURSOR_PREFIX}${encodeURIComponent(JSON.stringify(cursor))}`;
  }

  private decodeQueueCursor(value: string): ITicketQueueCursor {
    if (!value.startsWith(QUEUE_CURSOR_PREFIX)) {
      return { nextLink: value, pendingTicketIds: [] };
    }
    try {
      const parsed = JSON.parse(decodeURIComponent(value.slice(QUEUE_CURSOR_PREFIX.length))) as Partial<ITicketQueueCursor>;
      return {
        nextLink: typeof parsed.nextLink === "string" && parsed.nextLink ? parsed.nextLink : undefined,
        pendingTicketIds: Array.isArray(parsed.pendingTicketIds)
          ? parsed.pendingTicketIds.filter((id): id is number => Number.isInteger(id) && id > 0)
          : [],
      };
    } catch {
      throw new Error("TKT_QUERY_CONTINUATION_INVALID");
    }
  }

  private logDataQualityIssues(projection: string, failures: readonly ITicketMappingFailure[]): void {
    if (!failures.length) return;
    console.warn("[TKT_DATA_QUALITY]", JSON.stringify({
      projection,
      invalidItemCount: failures.length,
      issues: failures.slice(0, 20),
      truncated: failures.length > 20,
    }));
  }

  private validateCountRows(rows: readonly TicketListItem[]): {
    readonly items: readonly TicketListItem[];
    readonly failures: readonly ITicketMappingFailure[];
  } {
    const requiredProjection = [
      TICKET_FIELDS.id,
      TICKET_FIELDS.ticketNumber,
      TICKET_FIELDS.subject,
      TICKET_FIELDS.source,
      TICKET_FIELDS.status,
      TICKET_FIELDS.waitingReason,
      TICKET_FIELDS.approvalStatus,
      TICKET_FIELDS.customerLookupId,
      TICKET_FIELDS.projectLookupId,
      TICKET_FIELDS.createdAt,
    ];
    const valid: TicketListItem[] = [];
    const failures: ITicketMappingFailure[] = [];

    rows.forEach((row, index) => {
      // SharePoint returns every selected key, including null values. Some
      // isolated adapters/tests provide a deliberately smaller projection;
      // preserve that compatibility while enforcing the real list contract.
      if (!requiredProjection.every((field) => Object.prototype.hasOwnProperty.call(row, field))) {
        valid.push(row);
        return;
      }
      const mapped = mapSharePointTicketsPartially([row]);
      if (mapped.failures.length) {
        failures.push(...mapped.failures.map((failure) => ({
          ...failure,
          ticketIdentifier: failure.ticketIdentifier || `row ${index + 1}`,
        })));
      } else {
        valid.push(row);
      }
    });
    return { items: valid, failures };
  }

  private decodeSlaCursor(value: string): ISlaRiskCursor {
    if (!value.startsWith(SLA_CURSOR_PREFIX)) throw new Error("TKT_SLA_RISK_CURSOR_INVALID");
    try {
      const parsed = JSON.parse(decodeURIComponent(value.slice(SLA_CURSOR_PREFIX.length))) as Partial<ISlaRiskCursor>;
      if (!Number.isInteger(parsed.phase) || (parsed.phase as number) < 0 || !Array.isArray(parsed.pendingTicketIds)) {
        throw new Error("invalid shape");
      }
      const pendingTicketIds = parsed.pendingTicketIds.map(Number).filter((id) => Number.isInteger(id) && id > 0);
      if (pendingTicketIds.length !== parsed.pendingTicketIds.length) throw new Error("invalid ticket id");
      return { phase: parsed.phase as number, nextLink: parsed.nextLink, pendingTicketIds };
    } catch {
      throw new Error("TKT_SLA_RISK_CURSOR_INVALID");
    }
  }

  private async loadRiskStates(ticketIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
    const states = new Map<number, string>();
    if (!ENV_TSS_TICKET_SLA_LIST_TITLE) return states;
    const ids = Array.from(new Set(ticketIds.filter((id) => Number.isInteger(id) && id > 0)));
    for (let offset = 0; offset < ids.length; offset += MAX_SCOPE_VALUES_PER_FILTER) {
      const batch = ids.slice(offset, offset + MAX_SCOPE_VALUES_PER_FILTER);
      if (!batch.length) continue;
      const items = await this.getAllItems<Record<string, unknown>>(ENV_TSS_TICKET_SLA_LIST_TITLE, {
        select: ["TicketId/Id", "SlaStatus"],
        expand: ["TicketId"],
        filter: `(${batch.map((id) => `TicketIdId eq ${id}`).join(" or ")})`,
        top: MAX_SCOPE_VALUES_PER_FILTER,
      });
      items.forEach((item) => {
        const ticketId = Number((item.TicketId as { Id?: unknown } | undefined)?.Id);
        if (item.SlaStatus === "At Risk") states.set(ticketId, "AtRisk");
        if (item.SlaStatus === "Breached") states.set(ticketId, "Breached");
        if (item.SlaStatus === "On Track") states.set(ticketId, "OnTrack");
        if (item.SlaStatus === "Not Started") states.set(ticketId, "NotStarted");
        if (item.SlaStatus === "Met") states.set(ticketId, "Met");
      });
    }
    return states;
  }

  private emptyCounts(): ITicketQueueCountResult {
    return {
      myTickets: 0, teamQueue: 0, slaRisk: 0, pendingApproval: 0, all: 0,
      total: 0, newItems: 0, inProgress: 0, atRisk: 0, breached: 0,
    };
  }

  private async authorizationFilter(scope: EffectiveDataScopeExpression, actorEmail: string): Promise<string | undefined> {
    if (scope.all || scope.isSystemAdmin) return `${TICKET_FIELDS.id} gt 0`;
    if (hasAllTicketRegionScope(scope)) return `${TICKET_FIELDS.customerLookupId} gt 0`;
    const [customerIds, regionCustomerIds, projectIds, teamIds, participantTicketIds] = await Promise.all([
      this.resolveIds(ENV_TSS_CUSTOMERS_LIST_TITLE, "CustomerCode", scope.keyedScopes.Customer || []),
      this.resolveIds(ENV_TSS_CUSTOMERS_LIST_TITLE, "Region", scope.keyedScopes.Region || []),
      this.resolveIds(ENV_TSS_PROJECTS_LIST_TITLE, "ProjectCode", scope.keyedScopes.Project || []),
      this.resolveIds(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE, "TeamCode", scope.keyedScopes.Team || []),
      scope.dynamicScopes.includes("Participating")
        ? this.participants.listTicketIdsForActiveParticipant(actorEmail)
        : Promise.resolve([] as readonly number[]),
    ]);
    const clauses = [
      this.idClause(TICKET_FIELDS.customerLookupId, customerIds.concat(regionCustomerIds)),
      this.idClause(TICKET_FIELDS.projectLookupId, projectIds),
      this.idClause(TICKET_FIELDS.assignedTeamLookupId, teamIds),
      this.idClause(TICKET_FIELDS.id, participantTicketIds),
      scope.dynamicScopes.includes("Own") ? `${"Author"}/EMail eq ${this.quote(actorEmail)}` : undefined,
      scope.dynamicScopes.includes("Assigned") ? `${TICKET_FIELDS.primaryAssignee}/EMail eq ${this.quote(actorEmail)}` : undefined,
    ].filter((value): value is string => Boolean(value));
    return clauses.length ? (clauses.length === 1 ? clauses[0] : `(${clauses.join(" or ")})`) : undefined;
  }

  private async resolveIds(listTitle: string, field: string, values: readonly string[]): Promise<readonly number[]> {
    const normalized = Array.from(new Map(values.map((value) => [value.trim().toLowerCase(), value.trim()])).values()).filter(Boolean);
    if (normalized.length === 0) return [];
    // A single predicate remains bounded for SharePoint. Larger scope grants
    // are denied rather than silently broadening the query until composite
    // cursor support is added for the tenant's list indexes.
    if (normalized.length > MAX_SCOPE_VALUES_PER_FILTER) throw new Error("TKT_RBAC_SCOPE_FILTER_LIMIT");
    const result = await this.getItems<{ Id?: unknown }>(listTitle, {
      select: ["Id"],
      filter: normalized.length === 1
        ? `${field} eq ${this.quote(normalized[0])}`
        : `(${normalized.map((value) => `${field} eq ${this.quote(value)}`).join(" or ")})`,
      top: MAX_SCOPE_VALUES_PER_FILTER,
    });
    if (result.nextLink) throw new Error("TKT_RBAC_SCOPE_FILTER_LIMIT");
    return result.items.map((item) => Number(item.Id)).filter((id) => Number.isInteger(id) && id > 0);
  }

  private idClause(field: string, ids: readonly number[]): string | undefined {
    const unique = Array.from(new Set(ids)).filter((id) => Number.isInteger(id) && id > 0);
    if (unique.length === 0) return undefined;
    if (unique.length > MAX_SCOPE_VALUES_PER_FILTER) throw new Error("TKT_RBAC_SCOPE_FILTER_LIMIT");
    return unique.length === 1 ? `${field} eq ${unique[0]}` : `(${unique.map((id) => `${field} eq ${id}`).join(" or ")})`;
  }

  private businessFilter(input: ITicketQueryInput): string | undefined {
    const filters: string[] = [];
    if (input.status) {
      const statuses = Array.isArray(input.status) ? input.status : [input.status];
      filters.push(`(${statuses.map((status: TktStatus) => `${TICKET_FIELDS.status} eq ${this.quote(status)}`).join(" or ")})`);
    }
    if (input.customerId !== undefined) filters.push(`${TICKET_FIELDS.customerLookupId} eq ${input.customerId}`);
    if (input.projectId !== undefined) filters.push(`${TICKET_FIELDS.projectLookupId} eq ${input.projectId}`);
    if (input.assignedTeamId !== undefined) filters.push(`${TICKET_FIELDS.assignedTeamLookupId} eq ${input.assignedTeamId}`);
    if (input.assigneeId?.trim()) filters.push(`${TICKET_FIELDS.primaryAssignee}/EMail eq ${this.quote(input.assigneeId.trim())}`);
    if (input.requesterEmail?.trim()) {
      filters.push(`${TICKET_FIELDS.requesterEmail} eq ${this.quote(input.requesterEmail.trim())}`);
    }
    if (input.participantEmail?.trim()) {
      const email = this.quote(input.participantEmail.trim());
      filters.push(`(${TICKET_FIELDS.requesterEmail} eq ${email} or ${TICKET_FIELDS.primaryAssignee}/EMail eq ${email})`);
    }
    if (input.priority) filters.push(`${TICKET_FIELDS.priority} eq ${this.quote(input.priority)}`);
    if (input.ticketType) filters.push(`${TICKET_FIELDS.ticketType} eq ${this.quote(input.ticketType)}`);
    if (input.search?.trim()) {
      const search = this.quote(input.search.trim());
      filters.push(`(substringof(${search},${TICKET_FIELDS.ticketNumber}) or substringof(${search},${TICKET_FIELDS.subject}) or substringof(${search},${TICKET_FIELDS.requesterEmail}) or substringof(${search},${TICKET_FIELDS.customerCode}) or substringof(${search},${TICKET_FIELDS.projectCode}) or substringof(${search},${TICKET_FIELDS.deviceCode}) or substringof(${search},${TICKET_FIELDS.serialNumber}))`);
    }
    if (input.createdFrom) filters.push(`${TICKET_FIELDS.createdAt} ge datetime'${input.createdFrom.toISOString()}'`);
    if (input.createdTo) filters.push(`${TICKET_FIELDS.createdAt} le datetime'${input.createdTo.toISOString()}'`);
    return filters.length ? filters.join(" and ") : undefined;
  }

  private queueSelect(): readonly string[] {
    return [
      TICKET_FIELDS.id, TICKET_FIELDS.ticketNumber, TICKET_FIELDS.subject, TICKET_FIELDS.source,
      TICKET_FIELDS.status, TICKET_FIELDS.waitingReason, TICKET_FIELDS.approvalStatus,
      TICKET_FIELDS.requesterEmail, TICKET_FIELDS.requesterName, TICKET_FIELDS.priority,
      TICKET_FIELDS.ticketType, TICKET_FIELDS.serialNumber, TICKET_FIELDS.customerCode,
      TICKET_FIELDS.projectCode, TICKET_FIELDS.customerLookupId, TICKET_FIELDS.projectLookupId,
      TICKET_FIELDS.assignedTeamLookupId, TICKET_FIELDS.severityLookupId,
      `${TICKET_FIELDS.customerLookup}/Id`, `${TICKET_FIELDS.customerLookup}/CustomerCode`,
      `${TICKET_FIELDS.projectLookup}/Id`, `${TICKET_FIELDS.projectLookup}/ProjectCode`,
      `${TICKET_FIELDS.assignedTeamLookup}/Id`, `${TICKET_FIELDS.assignedTeamLookup}/TeamCode`,
      `${TICKET_FIELDS.severityLookup}/Id`, `${TICKET_FIELDS.severityLookup}/SeverityCode`,
      `${TICKET_FIELDS.primaryAssignee}/Id`, `${TICKET_FIELDS.primaryAssignee}/EMail`, `${TICKET_FIELDS.primaryAssignee}/Title`,
      "Author/EMail", TICKET_FIELDS.createdAt, TICKET_FIELDS.modifiedAt, TICKET_FIELDS.slaSnapshotJson,
    ];
  }

  private queueExpand(): readonly string[] {
    return [
      TICKET_FIELDS.customerLookup, TICKET_FIELDS.projectLookup, TICKET_FIELDS.assignedTeamLookup,
      TICKET_FIELDS.severityLookup, TICKET_FIELDS.primaryAssignee, "Author",
    ];
  }

  private detailSelect(): readonly string[] {
    return [...STANDARD_TICKET_SELECT_FIELDS, ...[
      TICKET_FIELDS.customerSnapshotJson,
      TICKET_FIELDS.projectSnapshotJson,
      TICKET_FIELDS.deviceSnapshotJson,
      TICKET_FIELDS.slaSnapshotJson,
    ]];
  }

  private queryKey(email: string, scope: EffectiveDataScopeExpression, input: ITicketQueryInput): string {
    return JSON.stringify({ email: email.trim().toLowerCase(), scope, input });
  }

  private quote(value: string): string { return `'${value.replace(/'/g, "''")}'`; }

  private listTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKETS_LIST_TITLE;
  }
}
