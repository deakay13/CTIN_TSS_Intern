import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_CUSTOMERS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { AuthorizationPolicy } from "@features/supportAccess/domain/policies/AuthorizationPolicy";
import type { EffectiveDataScopeExpression, IDataScopeResourceSnapshot } from "@features/supportAccess/domain/models";
import {
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import { AuthorizationService } from "@features/supportAccess/services";
import { SharePointSupportTeamRepository } from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";

import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketAccessGateway } from "../../contracts/ITicketDependencyGateways";
import {
  TICKET_PERMISSION_ACTION_CODE_LIST,
  hasAllTicketRegionScope,
  type ITicketAuthorizationResource,
  type ITicketRuntimeAccess,
  type TicketPermissionActionCode,
} from "../../contracts/TicketAuthorization";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";
import { ticketDiagnosticInfo } from "../../services/ticketDiagnostics";
import TicketRuntimeAccessResolver from "./TicketRuntimeAccessResolver";
import { SharePointTicketTeamVisibilityGateway } from "./SharePointTicketTeamVisibilityGateway";

class TicketScopeResourceResolver extends ListRepository {
  private readonly regionRequests = new Map<number, Promise<string | undefined>>();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async regionForCustomer(customerId: number): Promise<string | undefined> {
    const current = this.regionRequests.get(customerId);
    if (current) return current;
    const request = this.getAllItems<{ Region?: unknown }>(ENV_TSS_CUSTOMERS_LIST_TITLE, {
      select: ["Id", "Region"],
      filter: `Id eq ${customerId}`,
      top: 1,
    }).then((items) => {
      const region = items[0]?.Region;
      return typeof region === "string" && region.trim() ? region.trim() : undefined;
    });
    this.regionRequests.set(customerId, request);
    return request;
  }

  public async regionsForCustomers(customerIds: readonly number[]): Promise<ReadonlyMap<number, string | undefined>> {
    const ids = Array.from(new Set(customerIds));
    const missingIds = ids.filter((id) => !this.regionRequests.has(id));
    if (missingIds.length > 0) {
      const rows = await this.getAllItems<{ Id?: unknown; Region?: unknown }>(ENV_TSS_CUSTOMERS_LIST_TITLE, {
        select: ["Id", "Region"],
        filter: `(${missingIds.map((id) => `Id eq ${id}`).join(" or ")})`,
        top: Math.min(200, missingIds.length),
      });
      const regions = new Map(rows.map((row) => [
        Number(row.Id),
        typeof row.Region === "string" && row.Region.trim() ? row.Region.trim() : undefined,
      ]));
      missingIds.forEach((id) => this.regionRequests.set(id, Promise.resolve(regions.get(id))));
    }
    const values = await Promise.all(ids.map((id) => this.regionForCustomer(id)));
    return new Map(ids.map((id, index) => [id, values[index]] as [number, string | undefined]));
  }
}

/** Pending assignment effects must not grant stale Participating scope. */
class TicketPendingAssignmentResolver extends ListRepository {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async ticketIds(ids: readonly number[]): Promise<ReadonlySet<number>> {
    const distinct = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
    if (distinct.length === 0) return new Set();
    const rows = await this.getAllItems<{ TicketIdId?: unknown }>(ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, {
      select: ["TicketIdId"],
      filter: `(${distinct.map((id) => `TicketIdId eq ${id}`).join(" or ")}) and ActivityType eq 'Assign' and PersistenceState eq 'Pending'`,
      top: 200,
    });
    return new Set(rows.map((row) => Number(row.TicketIdId)).filter((id) => Number.isInteger(id) && id > 0));
  }
}
/**
 * TKT authorization adapter. It evaluates the complete TKT action catalog in
 * one RBAC v2 snapshot and applies the selected action's own data scope to a
 * ticket resource. Legacy TSS role values are intentionally ignored.
 */
export class SharePointTicketAccessGateway implements ITicketAccessGateway {
  private readonly authorizationPolicy = new AuthorizationPolicy();
  private readonly scopeResourceResolver: TicketScopeResourceResolver;
  private readonly participantRepository: SharePointTicketParticipantRepository;
  private readonly pendingAssignmentResolver: TicketPendingAssignmentResolver;
  private readonly runtimeAccessResolver: TicketRuntimeAccessResolver;
  private readonly teamVisibility: SharePointTicketTeamVisibilityGateway;

  public constructor(context: WebPartContext) {
    const actionRepo = new SharePointPermissionActionRepository(context);
    const setRepo = new SharePointPermissionSetRepository(context);
    const assignmentRepo = new SharePointPermissionAssignmentRepository(context);
    const teamRepo = new SharePointSupportTeamRepository(context);
    const authorizationService = new AuthorizationService(actionRepo, setRepo, assignmentRepo);
    const teamMembershipProvider = new SupportOrganizationTeamMembershipProvider(teamRepo);
    this.runtimeAccessResolver = new TicketRuntimeAccessResolver(authorizationService, teamMembershipProvider);
    this.scopeResourceResolver = new TicketScopeResourceResolver(context);
    this.participantRepository = new SharePointTicketParticipantRepository(context);
    this.pendingAssignmentResolver = new TicketPendingAssignmentResolver(context);
    this.teamVisibility = new SharePointTicketTeamVisibilityGateway(context);
  }

  public async getRuntimeAccess(email: string): Promise<ITicketRuntimeAccess> {
    return this.runtimeAccessResolver.resolve(email);
  }

  public async refreshRuntimeAccess(email: string): Promise<ITicketRuntimeAccess> {
    return this.runtimeAccessResolver.refresh(email);
  }

  public async canCreate(actor: ITicketActor, resource?: ITicketReadModel): Promise<boolean> {
    return this.canPerform(actor, resource, "ticket.create");
  }

  public async canRead(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean> {
    return this.canPerform(actor, ticket, "ticket.read");
  }

  public async canReadMany(actor: ITicketActor, tickets: readonly ITicketReadModel[]): Promise<readonly boolean[]> {
    const matrix = await this.canPerformMany(actor, tickets, ["ticket.read"]);
    return matrix.map((decision) => decision["ticket.read"]);
  }

  public async canPerform(
    actor: ITicketActor,
    ticketOrResource: ITicketReadModel | ITicketAuthorizationResource | undefined,
    actionCode: TicketPermissionActionCode,
  ): Promise<boolean> {
    if (!actor.email.trim()) {
      this.trace({ actionCode, actorEmail: actor.email, allowed: false, reason: "MISSING_ACTOR_EMAIL" });
      return false;
    }
    if (!TICKET_PERMISSION_ACTION_CODE_LIST.includes(actionCode)) {
      this.trace({ actionCode, actorEmail: actor.email, allowed: false, reason: "UNKNOWN_ACTION" });
      return false;
    }

    const access = await this.getRuntimeAccess(actor.email);
    const decision = access.snapshot.decisions[actionCode];
    if (!decision.allowed) {
      this.trace({
        actionCode,
        actorEmail: access.snapshot.principalEmail,
        allowed: false,
        decision: decision.decision,
        scope: this.scopeTrace(decision.effectiveScope),
        reason: decision.issues.length > 0 ? "INVALID_DATA_SCOPE" : "ACTION_NOT_GRANTED",
      });
      return false;
    }
    if (!ticketOrResource) {
      this.trace({
        actionCode,
        actorEmail: access.snapshot.principalEmail,
        allowed: true,
        decision: "granted",
        scope: this.scopeTrace(decision.effectiveScope),
        snapshotResolvedAt: access.snapshot.resolvedAt,
      });
      return true;
    }

    const resource = await this.resourceForAuthorization(ticketOrResource);
    const allowed = await this.isAllowedForActor(ticketOrResource, resource, decision.effectiveScope, access.snapshot.principalEmail);
    this.trace({
      actionCode,
      actorEmail: access.snapshot.principalEmail,
      allowed,
      decision: "granted",
      scope: this.scopeTrace(decision.effectiveScope),
      ticket: "ticketCode" in ticketOrResource
        ? { id: ticketOrResource.id, code: ticketOrResource.ticketCode, ...this.safeResourceTrace(resource) }
        : { id: ticketOrResource.id, ...this.safeResourceTrace(resource) },
      reason: allowed ? "ALLOWED" : "DATA_SCOPE_DENIED",
    });
    return allowed;
  }

  /** Resolves one RBAC snapshot and one resource-enrichment batch for a queue page. */
  public async canPerformMany(
    actor: ITicketActor,
    ticketOrResources: readonly (ITicketReadModel | ITicketAuthorizationResource | undefined)[],
    actionCodes: readonly TicketPermissionActionCode[],
  ): Promise<readonly Readonly<Record<TicketPermissionActionCode, boolean>>[]> {
    const actions = Array.from(new Set(actionCodes)).filter((action) => TICKET_PERMISSION_ACTION_CODE_LIST.includes(action));
    const deny = (): Record<TicketPermissionActionCode, boolean> => {
      const result = {} as Record<TicketPermissionActionCode, boolean>;
      TICKET_PERMISSION_ACTION_CODE_LIST.forEach((action) => { result[action] = false; });
      return result;
    };
    if (!actor.email.trim() || actions.length === 0) return ticketOrResources.map(deny);

    const startedAt = Date.now();
    const access = await this.getRuntimeAccess(actor.email);
    const grantedActions = actions.filter((action) => access.snapshot.decisions[action].allowed);
    if (grantedActions.length === 0) return ticketOrResources.map(deny);

    const needsRegion = grantedActions.some((action) => Boolean(access.snapshot.decisions[action].effectiveScope.keyedScopes.Region));
    const needsParticipants = grantedActions.some((action) => access.snapshot.decisions[action].effectiveScope.dynamicScopes.includes("Participating"));
    const tickets = ticketOrResources.filter((resource): resource is ITicketReadModel => Boolean(resource && "ticketCode" in resource));
    const regions = needsRegion
      ? await this.scopeResourceResolver.regionsForCustomers(tickets.map((ticket) => ticket.customerId))
      : new Map<number, string | undefined>();
    const participants = needsParticipants
      ? await this.participantRepository.listEmailsByTicketIds(tickets.map((ticket) => ticket.id))
      : new Map<number, readonly string[]>();
    const memberTeamIds = needsParticipants
      ? new Set(await this.teamVisibility.listActiveTeamIdsForUser(access.snapshot.principalEmail))
      : new Set<number>();
    const pendingAssignments = needsParticipants
      ? await this.pendingAssignmentResolver.ticketIds(tickets.map((ticket) => ticket.id))
      : new Set<number>();
    const resources = await Promise.all(ticketOrResources.map(async (resource) => {
      if (!resource) return undefined;
      if ("ticketCode" in resource) return this.resourceForTicket(resource, regions.get(resource.customerId), pendingAssignments.has(resource.id) ? undefined : participants.get(resource.id));
      if (!needsRegion || !resource.customerId || resource.regionKey) return resource;
      return { ...resource, regionKey: await this.scopeResourceResolver.regionForCustomer(resource.customerId) };
    }));
    const result = resources.map((resource, index) => {
      const matrix = deny();
      if (!resource) return matrix;
      actions.forEach((action) => {
        const decision = access.snapshot.decisions[action];
        matrix[action] = decision.allowed && (
          this.isTeamMemberForTicket(ticketOrResources[index], decision.effectiveScope, memberTeamIds)
          || this.isAllowed(resource, decision.effectiveScope, access.snapshot.principalEmail)
        );
      });
      return matrix;
    });
    this.trace({
      actionCode: actions.join(","), actorEmail: access.snapshot.principalEmail,
      snapshotResolvedAt: access.snapshot.resolvedAt, sharePointItemCount: resources.length,
      regionBatchCount: needsRegion ? 1 : 0, participantBatchCount: needsParticipants ? 1 : 0,
      durationMs: Date.now() - startedAt,
    });
    return result;
  }

  private isAllowed(resource: IDataScopeResourceSnapshot, scope: EffectiveDataScopeExpression, actorEmail: string): boolean {
    if (hasAllTicketRegionScope(scope) && (resource.regionKey || resource.customerKey)) return true;
    return this.authorizationPolicy.isResourceAllowed(resource, scope, actorEmail);
  }

  private async isAllowedForActor(
    ticketOrResource: ITicketReadModel | ITicketAuthorizationResource,
    resource: IDataScopeResourceSnapshot,
    scope: EffectiveDataScopeExpression,
    actorEmail: string,
  ): Promise<boolean> {
    if ("ticketCode" in ticketOrResource && scope.dynamicScopes.includes("Participating") && ticketOrResource.assignedTeamId) {
      const teamIds = await this.teamVisibility.listActiveTeamIdsForUser(actorEmail);
      if (teamIds.includes(ticketOrResource.assignedTeamId)) return true;
    }
    return this.isAllowed(resource, scope, actorEmail);
  }

  private isTeamMemberForTicket(
    resource: ITicketReadModel | ITicketAuthorizationResource | undefined,
    scope: EffectiveDataScopeExpression,
    teamIds: ReadonlySet<number>,
  ): boolean {
    return Boolean(
      resource && "ticketCode" in resource && scope.dynamicScopes.includes("Participating")
      && resource.assignedTeamId && teamIds.has(resource.assignedTeamId),
    );
  }

  private resourceForTicket(
    ticket: ITicketReadModel,
    regionKey?: string,
    participantEmails?: readonly string[],
  ): IDataScopeResourceSnapshot {
    return {
      id: ticket.id,
      regionKey,
      assignedTeamKey: ticket.assignedTeamKey,
      projectKey: ticket.projectSnapshot?.code,
      customerKey: ticket.customerSnapshot?.code,
      createdByEmail: ticket.createdByEmail,
      primaryAssigneeEmail: ticket.primaryAssigneeId,
      participantEmails: participantEmails ? [...participantEmails] : undefined,
    };
  }

  private async resourceForAuthorization(
    ticketOrResource: ITicketReadModel | ITicketAuthorizationResource,
  ): Promise<IDataScopeResourceSnapshot> {
    if ("ticketCode" in ticketOrResource) {
      const regionKey = await this.scopeResourceResolver.regionForCustomer(ticketOrResource.customerId);
      const participants = await this.participantRepository.listEmailsByTicketIds([ticketOrResource.id]);
      const pendingAssignments = await this.pendingAssignmentResolver.ticketIds([ticketOrResource.id]);
      return this.resourceForTicket(ticketOrResource, regionKey, pendingAssignments.has(ticketOrResource.id) ? undefined : participants.get(ticketOrResource.id));
    }

    const regionKey = ticketOrResource.customerId
      ? await this.scopeResourceResolver.regionForCustomer(ticketOrResource.customerId)
      : ticketOrResource.regionKey;
    return { ...ticketOrResource, regionKey };
  }

  private scopeTrace(scope: EffectiveDataScopeExpression): object {
    return {
      all: scope.all,
      isSystemAdmin: scope.isSystemAdmin,
      keyedScopes: scope.keyedScopes,
      dynamicScopes: scope.dynamicScopes,
      sources: scope.sources,
      issues: scope.issues,
    };
  }

  private safeResourceTrace(resource: IDataScopeResourceSnapshot): object {
    return {
      regionKey: resource.regionKey,
      customerKey: resource.customerKey,
      projectKey: resource.projectKey,
      assignedTeamKey: resource.assignedTeamKey,
    };
  }

  private trace(value: object): void {
    ticketDiagnosticInfo("[TKT_RBAC_TRACE]", JSON.stringify(value));
  }

}
