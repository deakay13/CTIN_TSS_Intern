import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { EffectiveDataScopeExpression } from "@features/supportAccess/domain/models";

import { TICKET_FIELDS } from "../../config/ticketSharePointSchema";
import type { ITicketActor, ITicketQueryInput, ITicketQueryPage, ITicketReadModel, TktStatus } from "../../contracts/ITicketContracts";
import type { IAuthorizedTicketQueryGateway } from "../../contracts/ITicketDependencyGateways";
import {
  TICKET_PERMISSION_ACTION_CODES,
  hasAllTicketRegionScope,
} from "../../contracts/TicketAuthorization";
import { mapSharePointTicket, STANDARD_TICKET_SELECT_FIELDS, TICKET_EXPAND_FIELDS, type TicketListItem } from "./TicketSharePointMapper";
import { SharePointTicketAccessGateway } from "./SharePointTicketAccessGateway";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";

const MAX_SCOPE_VALUES_PER_FILTER = 50;
const MAX_PAGE_SIZE = 100;

/**
 * Ticket read adapter. It intentionally owns OData construction so that a
 * resource outside ticket.read scope is never returned to TicketQueryService.
 */
export class SharePointAuthorizedTicketQueryGateway
extends ListRepository
implements IAuthorizedTicketQueryGateway {
  private readonly participants: SharePointTicketParticipantRepository;
  private readonly inFlight = new Map<string, Promise<ITicketQueryPage>>();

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
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, input.pageSize || 20));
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
    const result = input.continuationToken
      ? await this.getItemsByUrl<TicketListItem>(input.continuationToken)
      : await this.getItems<TicketListItem>(this.listTitle(), {
        select: [...this.queueSelect()],
        expand: TICKET_EXPAND_FIELDS.slice(),
        filter,
        orderBy: [{ field: TICKET_FIELDS.id, ascending: false }],
        top: pageSize,
      });
    const items = result.items.map(mapSharePointTicket);
    console.info("[TKT_QUERY_PERFORMANCE]", JSON.stringify({
      durationMs: Date.now() - startedAt,
      projection: "queue",
      cacheHit: false,
      sharePointRequestCount: 1,
      scopeBranches: 1,
      renderedItemCount: items.length,
    }));
    return {
      items,
      page,
      pageSize,
      hasNextPage: Boolean(result.nextLink),
      continuationToken: result.nextLink,
    };
  }

  private async readScope(actor: ITicketActor): Promise<EffectiveDataScopeExpression | undefined> {
    if (!actor.email.trim()) return undefined;
    const runtime = await this.access.getRuntimeAccess(actor.email);
    const decision = runtime.snapshot.decisions[TICKET_PERMISSION_ACTION_CODES.read];
    return decision?.allowed && decision.issues.length === 0 ? decision.effectiveScope : undefined;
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
      const email = this.quote(input.requesterEmail.trim());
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
    return [...STANDARD_TICKET_SELECT_FIELDS, TICKET_FIELDS.slaSnapshotJson];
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
