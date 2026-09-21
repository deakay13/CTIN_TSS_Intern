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
import { normalizeRegionCode } from "@features/supportCore";

import { TICKET_FIELDS } from "../../config/ticketSharePointSchema";
import type { ITicketActor, ITicketQueryInput, ITicketQueryPage, ITicketReadModel, ITicketQueueCountResult } from "../../contracts/ITicketContracts";
import type { IAuthorizedTicketQueryGateway } from "../../contracts/ITicketDependencyGateways";
import {
  TICKET_PERMISSION_ACTION_CODES,
  hasAllTicketRegionScope,
} from "../../contracts/TicketAuthorization";
import { mapSharePointTicket, mapSharePointTicketsPartially, STANDARD_TICKET_SELECT_FIELDS, TICKET_EXPAND_FIELDS, type ITicketMappingFailure, type TicketListItem } from "./TicketSharePointMapper";
import { SharePointTicketAccessGateway } from "./SharePointTicketAccessGateway";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";
import { SharePointTicketTeamVisibilityGateway } from "./SharePointTicketTeamVisibilityGateway";
import { SharePointTicketPendingAssignmentResolver } from "./SharePointTicketPendingAssignmentResolver";
import { SharePointTicketAssigneeNameResolver } from "./SharePointTicketAssigneeNameResolver";
import { ticketDiagnosticInfo, ticketDiagnosticWarn } from "../../services/ticketDiagnostics";
import { buildTicketBusinessFilter, quoteODataLiteral } from "./TicketReadQueryFilterBuilder";

const MAX_SCOPE_VALUES_PER_FILTER = 50;
const MAX_PAGE_SIZE = 100;
const COUNT_PAGE_SIZE = 500;
const COUNT_CACHE_TTL_MS = 60_000;
const SLA_CURSOR_PREFIX = "tkt-sla-risk:";

interface ISlaRiskCursor {
  readonly phase: number;
  readonly nextLink?: string;
  readonly pendingTicketIds: readonly number[];
}

interface ITicketRegionCatalog {
  readonly projectRegions: ReadonlyMap<number, string>;
  readonly customerRegions: ReadonlyMap<number, string>;
}

interface ITicketRegionFilter {
  readonly targetRegion: string;
  readonly catalog: ITicketRegionCatalog;
}

/**
 * Ticket read adapter. It intentionally owns OData construction so that a
 * resource outside ticket.read scope is never returned to TicketQueryService.
 */
export class SharePointAuthorizedTicketQueryGateway
extends ListRepository
implements IAuthorizedTicketQueryGateway {
  private readonly participants: SharePointTicketParticipantRepository;
  private readonly teamVisibility: SharePointTicketTeamVisibilityGateway;
  private readonly pendingAssignmentResolver: SharePointTicketPendingAssignmentResolver;
  private readonly assigneeResolver: SharePointTicketAssigneeNameResolver;
  private readonly inFlight = new Map<string, Promise<ITicketQueryPage>>();
  private readonly countCache = new Map<string, { expiresAt: number; value: ITicketQueueCountResult }>();
  private regionCatalogCache?: { expiresAt: number; value: Promise<ITicketRegionCatalog> };

  public constructor(
    context: WebPartContext,
    private readonly access: SharePointTicketAccessGateway,
    assigneeResolver?: SharePointTicketAssigneeNameResolver,
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.participants = new SharePointTicketParticipantRepository(context);
    this.teamVisibility = new SharePointTicketTeamVisibilityGateway(context);
    this.pendingAssignmentResolver = new SharePointTicketPendingAssignmentResolver(context);
    this.assigneeResolver = assigneeResolver || new SharePointTicketAssigneeNameResolver(context);
  }

  public async getReadableById(actor: ITicketActor, ticketId: number): Promise<ITicketReadModel | undefined> {
    if (!Number.isInteger(ticketId) || ticketId <= 0) return undefined;
    const scope = await this.readScope(actor);
    if (!scope) return undefined;
    // Filtering by the single Id already narrows to at most one row, so the
    // full breadth authorization filter (every customer/project/team id the
    // actor can see) must not be embedded in this query: combined with the
    // already-long $select/$expand it can push the request past SharePoint's
    // maxQueryStringLength for actors with wide scope. Fetch the row alone
    // and check it against the resolved scope in memory instead.
    const result = await this.getItems<TicketListItem>(this.listTitle(), {
      expand: TICKET_EXPAND_FIELDS.slice(),
      filter: `${TICKET_FIELDS.id} eq ${ticketId}`,
      top: 1,
      select: [...this.detailSelect()],
    });
    if (!result.items[0]) return undefined;
    const ticket = mapSharePointTicket(result.items[0]);
    if (!(await this.isTicketWithinScope(scope, actor.email, ticket))) return undefined;
    const participants = await this.participants.list(ticketId);
    const primaryParticipant = participants.find((participant) =>
      participant.isActive && participant.role === "Assignee");
    const candidate: ITicketReadModel = {
      ...ticket,
      primaryAssigneeId: ticket.primaryAssigneeId || primaryParticipant?.login,
      participants: participants.map((participant) => ({
        id: participant.id,
        email: participant.login,
        role: participant.role,
        isActive: participant.isActive,
      })),
    };
    return (await this.assigneeResolver.enrichTicket(candidate)) || candidate;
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
        ticketDiagnosticInfo("[TKT_COUNT_PERFORMANCE]", JSON.stringify({ cacheHit: true, durationMs: 0 }));
        return cached.value;
      }
    }
    const startedAt = Date.now();
    const authorizationFilter = await this.authorizationFilter(scope, actor.email);
    if (!authorizationFilter) return this.emptyCounts();
    const businessFilter = buildTicketBusinessFilter(input);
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
    const regionFilter = await this.loadRegionFilter(input.region);
    const validRows = regionFilter
      ? countValidation.items.filter((row) => this.matchesRegionIds(
          Number(row[TICKET_FIELDS.projectLookupId]),
          Number(row[TICKET_FIELDS.customerLookupId]),
          regionFilter,
        ))
      : countValidation.items;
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
    ticketDiagnosticInfo("[TKT_COUNT_PERFORMANCE]", JSON.stringify({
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
    const businessFilter = buildTicketBusinessFilter(input);
    const filter = businessFilter ? `(${authorizationFilter}) and (${businessFilter})` : authorizationFilter;
    const startedAt = Date.now();
    if (input.slaState === "Risk" || input.slaState === "AtRisk" || input.slaState === "Breached" || input.slaState === "OnTrack") {
      return this.loadSlaRiskPage(filter, input, page, pageSize, startedAt);
    }
    let result = input.continuationToken
      ? await this.getItemsByUrl<TicketListItem>(input.continuationToken)
      : await this.getItems<TicketListItem>(this.listTitle(), {
          select: [...this.queueSelect()],
          expand: [...this.queueExpand()],
          filter,
          orderBy: [{ field: TICKET_FIELDS.id, ascending: false }],
          top: pageSize,
        });
    const regionFilter = await this.loadRegionFilter(input.region);
    const visited = new Set<string>();
    if (input.continuationToken) visited.add(input.continuationToken);
    let regionItems = regionFilter
      ? result.items.filter((item) => this.matchesRegionIds(
          Number(item[TICKET_FIELDS.projectLookupId]),
          Number(item[TICKET_FIELDS.customerLookupId]),
          regionFilter,
        ))
      : result.items;
    while (regionFilter && regionItems.length === 0 && result.nextLink) {
      if (visited.has(result.nextLink)) throw new Error("TKT_QUERY_CONTINUATION_REPEATED");
      visited.add(result.nextLink);
      result = await this.getItemsByUrl<TicketListItem>(result.nextLink);
      regionItems = result.items.filter((item) => this.matchesRegionIds(
        Number(item[TICKET_FIELDS.projectLookupId]),
        Number(item[TICKET_FIELDS.customerLookupId]),
        regionFilter,
      ));
    }
    if (result.nextLink && visited.has(result.nextLink)) {
      throw new Error("TKT_QUERY_CONTINUATION_REPEATED");
    }
    const mapped = mapSharePointTicketsPartially(regionItems);
    const enrichedItems = await this.assigneeResolver.enrichTickets(mapped.items);

    this.logDataQualityIssues("queue", mapped.failures);
    const hasNextPage = Boolean(result.nextLink);
    // Intentionally always on while validating Ticket data-scope behavior in the deployed web part.
    // eslint-disable-next-line no-console
    console.log("[TKT_DATA_SCOPE_CHECK]", JSON.stringify({
      stage: "queue-result",
      actorEmail,
      effectiveScope: scope,
      authorizationFilter,
      businessFilter,
      appliedFilter: filter,
      sharePointItemCount: result.items.length,
      renderedItemCount: enrichedItems.length,
      tickets: enrichedItems.map((item) => ({ id: item.id, code: item.ticketCode })),
    }, null, 2));
    ticketDiagnosticInfo("[TKT_QUERY_PERFORMANCE]", JSON.stringify({
      durationMs: Date.now() - startedAt,
      projection: "queue",
      cacheHit: false,
      sharePointRequestCount: 1,
      scopeBranches: 1,
      renderedItemCount: enrichedItems.length,
      skippedInvalidItemCount: mapped.failures.length,
    }));
    return {
      items: enrichedItems,
      page,
      pageSize,
      hasNextPage,
      continuationToken: result.nextLink,
      dataQualityIssueCount: mapped.failures.length || undefined,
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
    const regionFilter = await this.loadRegionFilter(input.region);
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
              filter: `SlaStatus eq ${quoteODataLiteral(phases[cursor.phase])}`,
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

      const readable = await this.loadReadableTicketsByIds(candidateIds, authorizationFilter);
      requestCount += Math.ceil(candidateIds.length / MAX_SCOPE_VALUES_PER_FILTER);
      const authoritativeState = phases[cursor.phase] === "Breached"
        ? "Breached"
        : phases[cursor.phase] === "At Risk"
          ? "AtRisk"
          : "OnTrack";
      const readableWithSla = readable
        .filter((ticket) => !regionFilter || this.matchesRegionIds(ticket.projectId, ticket.customerId, regionFilter))
        .map((ticket) => ({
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
    ticketDiagnosticInfo("[TKT_QUERY_PERFORMANCE]", JSON.stringify({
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
    // Intentionally bypasses ticketDiagnostics so this authorization evidence needs no debug flag.
    // eslint-disable-next-line no-console
    console.log("[TKT_DATA_SCOPE_CHECK]", JSON.stringify({
      stage: "authorization-decision",
      actorEmail: actor.email,
      action: TICKET_PERMISSION_ACTION_CODES.read,
      allowed: decision?.allowed === true,
      decision: decision?.decision,
      issues: decision?.issues || [],
      effectiveScope: decision?.effectiveScope,
    }, null, 2));
    return decision?.allowed && decision.issues.length === 0 ? decision.effectiveScope : undefined;
  }

  private async loadReadableTicketsByIds(
    ticketIds: readonly number[],
    authorizationFilter: string,
  ): Promise<readonly ITicketReadModel[]> {
    const byId = new Map<number, ITicketReadModel>();
    for (let offset = 0; offset < ticketIds.length; offset += MAX_SCOPE_VALUES_PER_FILTER) {
      const batch = ticketIds.slice(offset, offset + MAX_SCOPE_VALUES_PER_FILTER);
      if (!batch.length) continue;
      const idFilter = batch.length === 1
        ? `${TICKET_FIELDS.id} eq ${batch[0]}`
        : `(${batch.map((id) => `${TICKET_FIELDS.id} eq ${id}`).join(" or ")})`;
      const clauses = [authorizationFilter, idFilter];
      const result = await this.getItems<TicketListItem>(this.listTitle(), {
        select: [...this.queueSelect()],
        expand: [...this.queueExpand()],
        filter: clauses.map((clause) => `(${clause})`).join(" and "),
        top: batch.length,
      });
      const mapped = mapSharePointTicketsPartially(result.items);
      const enrichedItems = await this.assigneeResolver.enrichTickets(mapped.items);
      this.logDataQualityIssues("sla-risk-queue", mapped.failures);
      enrichedItems.forEach((ticket) => byId.set(ticket.id, ticket));
    }
    return ticketIds.map((id) => byId.get(id)).filter((ticket): ticket is ITicketReadModel => Boolean(ticket));
  }

  private encodeSlaCursor(cursor: ISlaRiskCursor): string {
    return `${SLA_CURSOR_PREFIX}${encodeURIComponent(JSON.stringify(cursor))}`;
  }

  private logDataQualityIssues(projection: string, failures: readonly ITicketMappingFailure[]): void {
    if (!failures.length) return;
    ticketDiagnosticWarn("[TKT_DATA_QUALITY]", JSON.stringify({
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
    const grants = await this.resolveScopeGrants(scope, actorEmail);
    const clauses = [
      this.idClause(TICKET_FIELDS.customerLookupId, grants.customerIds.concat(grants.regionCustomerIds)),
      this.idClause(TICKET_FIELDS.projectLookupId, grants.projectIds),
      this.idClause(TICKET_FIELDS.assignedTeamLookupId, grants.teamIds),
      this.idClause(TICKET_FIELDS.assignedTeamLookupId, grants.memberTeamIds),
      this.idClause(TICKET_FIELDS.id, grants.participantTicketIds),
      grants.own ? `${"Author"}/EMail eq ${quoteODataLiteral(actorEmail)}` : undefined,
      grants.assigned ? `${TICKET_FIELDS.primaryAssignee}/EMail eq ${quoteODataLiteral(actorEmail)}` : undefined,
    ].filter((value): value is string => Boolean(value));
    return clauses.length ? (clauses.length === 1 ? clauses[0] : `(${clauses.join(" or ")})`) : undefined;
  }

  /**
   * Resolves the same scope grants authorizationFilter turns into OData
   * clauses, but as plain id sets/flags so a single already-identified
   * record can be authorization-checked in memory instead of round-tripping
   * through another SharePoint filter (see getReadableById / isTicketWithinScope).
   */
  private async resolveScopeGrants(scope: EffectiveDataScopeExpression, actorEmail: string): Promise<{
    readonly customerIds: readonly number[];
    readonly regionCustomerIds: readonly number[];
    readonly projectIds: readonly number[];
    readonly teamIds: readonly number[];
    readonly memberTeamIds: readonly number[];
    readonly participantTicketIds: readonly number[];
    readonly own: boolean;
    readonly assigned: boolean;
  }> {
    const [customerIds, regionCustomerIds, projectIds, teamIds, participantTicketIds, memberTeamIds] = await Promise.all([
      this.resolveIds(ENV_TSS_CUSTOMERS_LIST_TITLE, "CustomerCode", scope.keyedScopes.Customer || []),
      this.resolveRegionCustomerIds(scope.keyedScopes.Region || []),
      this.resolveIds(ENV_TSS_PROJECTS_LIST_TITLE, "ProjectCode", scope.keyedScopes.Project || []),
      this.resolveIds(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE, "TeamCode", scope.keyedScopes.Team || []),
      scope.dynamicScopes.includes("Participating")
        ? this.participants.listTicketIdsForActiveParticipant(actorEmail)
        : Promise.resolve([] as readonly number[]),
      scope.dynamicScopes.includes("Participating")
        ? this.teamVisibility.listActiveTeamIdsForUser(actorEmail)
        : Promise.resolve([] as readonly number[]),
    ]);
    const pendingParticipantTicketIds = await this.pendingAssignmentResolver.ticketIds(participantTicketIds);
    const completedParticipantTicketIds = participantTicketIds.filter((id) => !pendingParticipantTicketIds.has(id));
    return {
      customerIds,
      regionCustomerIds,
      projectIds,
      teamIds,
      memberTeamIds,
      participantTicketIds: completedParticipantTicketIds,
      own: scope.dynamicScopes.includes("Own"),
      assigned: scope.dynamicScopes.includes("Assigned"),
    };
  }

  /**
   * In-memory equivalent of authorizationFilter for a single, already-fetched
   * ticket. Used by getReadableById so a lookup by exact Id never has to pay
   * for the full breadth authorization filter in the SharePoint query string.
   */
  private async isTicketWithinScope(
    scope: EffectiveDataScopeExpression,
    actorEmail: string,
    ticket: ITicketReadModel,
  ): Promise<boolean> {
    // Mirrors authorizationFilter's "id gt 0" / "customerLookupId gt 0"
    // clauses, which exist only to give SharePoint a syntactically valid
    // always-true predicate for these unrestricted scopes — not a real
    // narrowing condition — so the in-memory check is unconditional here too.
    if (scope.all || scope.isSystemAdmin || hasAllTicketRegionScope(scope)) return true;
    const grants = await this.resolveScopeGrants(scope, actorEmail);
    const customerIds = new Set(grants.customerIds.concat(grants.regionCustomerIds));
    const teamIds = new Set(grants.teamIds.concat(grants.memberTeamIds));
    const participantTicketIds = new Set(grants.participantTicketIds);
    const normalizedActorEmail = actorEmail.trim().toLowerCase();
    if (ticket.customerId !== undefined && customerIds.has(ticket.customerId)) return true;
    if (ticket.projectId !== undefined && grants.projectIds.includes(ticket.projectId)) return true;
    if (ticket.assignedTeamId !== undefined && teamIds.has(ticket.assignedTeamId)) return true;
    if (participantTicketIds.has(ticket.id)) return true;
    if (grants.own && ticket.createdByEmail?.trim().toLowerCase() === normalizedActorEmail) return true;
    if (grants.assigned && ticket.primaryAssigneeId?.trim().toLowerCase() === normalizedActorEmail) return true;
    return false;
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
        ? `${field} eq ${quoteODataLiteral(normalized[0])}`
        : `(${normalized.map((value) => `${field} eq ${quoteODataLiteral(value)}`).join(" or ")})`,
      top: MAX_SCOPE_VALUES_PER_FILTER,
    });
    if (result.nextLink) throw new Error("TKT_RBAC_SCOPE_FILTER_LIMIT");
    return result.items.map((item) => Number(item.Id)).filter((id) => Number.isInteger(id) && id > 0);
  }

  /**
   * Region scope keys mix English codes ("Central") with raw SharePoint
   * region text ("Miền Trung", "Toàn quốc"). Unlike resolveIds's other
   * fields (CustomerCode/ProjectCode/TeamCode, which are unambiguous unique
   * codes), a literal `Region eq '<code>'` OData filter silently matches
   * nothing once the Customers list stores Vietnamese labels. This loads
   * every active customer's region once and matches client-side with
   * normalizeRegionCode. Region authorization remains strict after
   * normalization, so a nationwide customer does not match North/Central/South.
   */
  private async resolveRegionCustomerIds(regionKeys: readonly string[]): Promise<readonly number[]> {
    const scopedRegions = new Set(regionKeys.map(normalizeRegionCode).filter(Boolean));
    if (scopedRegions.size === 0) return [];
    const rows = await this.getAllItems<{ Id?: unknown; Region?: unknown }>(ENV_TSS_CUSTOMERS_LIST_TITLE, {
      select: ["Id", "Region"],
      filter: "IsActive eq 1",
    });
    return rows
      .filter((row) => {
        const region = normalizeRegionCode(typeof row.Region === "string" ? row.Region : undefined);
        return scopedRegions.has(region);
      })
      .map((row) => Number(row.Id))
      .filter((id) => Number.isInteger(id) && id > 0);
  }

  private async loadRegionFilter(regionKey?: string): Promise<ITicketRegionFilter | undefined> {
    const targetRegion = normalizeRegionCode(regionKey);
    if (!targetRegion) return undefined;
    return { targetRegion, catalog: await this.loadRegionCatalog() };
  }

  private async loadRegionCatalog(): Promise<ITicketRegionCatalog> {
    if (this.regionCatalogCache && this.regionCatalogCache.expiresAt > Date.now()) {
      return this.regionCatalogCache.value;
    }
    const value = Promise.all([
      this.getAllItems<{ Id?: unknown; Region?: unknown }>(ENV_TSS_PROJECTS_LIST_TITLE, { select: ["Id", "Region"] }),
      this.getAllItems<{ Id?: unknown; Region?: unknown }>(ENV_TSS_CUSTOMERS_LIST_TITLE, { select: ["Id", "Region"] }),
    ]).then(([projects, customers]) => ({
      projectRegions: new Map(projects
        .map((row) => [Number(row.Id), normalizeRegionCode(typeof row.Region === "string" ? row.Region : undefined)] as const)
        .filter(([id]) => Number.isInteger(id) && id > 0)),
      customerRegions: new Map(customers
        .map((row) => [Number(row.Id), normalizeRegionCode(typeof row.Region === "string" ? row.Region : undefined)] as const)
        .filter(([id]) => Number.isInteger(id) && id > 0)),
    }));
    this.regionCatalogCache = { expiresAt: Date.now() + COUNT_CACHE_TTL_MS, value };
    return value;
  }

  /** Project.Region wins; Customer.Region is used only when Project.Region is empty. */
  private matchesRegionIds(
    projectId: number | undefined,
    customerId: number | undefined,
    filter: ITicketRegionFilter,
  ): boolean {
    const projectRegion = projectId && Number.isInteger(projectId)
      ? filter.catalog.projectRegions.get(projectId)
      : undefined;
    const customerRegion = customerId && Number.isInteger(customerId)
      ? filter.catalog.customerRegions.get(customerId)
      : undefined;
    return (projectRegion || customerRegion || "") === filter.targetRegion;
  }

  private idClause(field: string, ids: readonly number[]): string | undefined {
    const unique = Array.from(new Set(ids)).filter((id) => Number.isInteger(id) && id > 0);
    if (unique.length === 0) return undefined;
    if (unique.length > MAX_SCOPE_VALUES_PER_FILTER) throw new Error("TKT_RBAC_SCOPE_FILTER_LIMIT");
    return unique.length === 1 ? `${field} eq ${unique[0]}` : `(${unique.map((id) => `${field} eq ${id}`).join(" or ")})`;
  }

 private queueSelect(): readonly string[] {
    return [
      TICKET_FIELDS.id, TICKET_FIELDS.ticketNumber, TICKET_FIELDS.subject, TICKET_FIELDS.source,
      TICKET_FIELDS.status, TICKET_FIELDS.waitingReason, TICKET_FIELDS.approvalStatus,
      TICKET_FIELDS.requesterEmail, TICKET_FIELDS.requesterName, TICKET_FIELDS.priority,
      TICKET_FIELDS.ticketType, TICKET_FIELDS.serialNumber, TICKET_FIELDS.scopeResolutionState, TICKET_FIELDS.customerCode,
      TICKET_FIELDS.projectCode, TICKET_FIELDS.customerLookupId, TICKET_FIELDS.projectLookupId,
      TICKET_FIELDS.assignedTeamLookupId, TICKET_FIELDS.severityLookupId,
      `${TICKET_FIELDS.customerLookup}/CustomerCode`,
      `${TICKET_FIELDS.projectLookup}/ProjectCode`,
      `${TICKET_FIELDS.assignedTeamLookup}/TeamCode`,
      `${TICKET_FIELDS.severityLookup}/SeverityCode`, `${TICKET_FIELDS.severityLookup}/Level`,
      `${TICKET_FIELDS.primaryAssignee}/EMail`, `${TICKET_FIELDS.primaryAssignee}/Title`,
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

  private listTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKETS_LIST_TITLE;
  }
}
