import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_CUSTOMERS_LIST_TITLE, ENV_TSS_DATA_SOURCE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { AuthorizationPolicy } from "@features/supportAccess/domain/policies/AuthorizationPolicy";
import type { EffectiveDataScopeExpression } from "@features/supportAccess/domain/models";
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import { AuthorizationService } from "@features/supportAccess/services";
import {
  SharePointSupportTeamRepository,
  SupportTeamRepositoryMock,
} from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";

import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketAccessGateway } from "../../contracts/ITicketDependencyGateways";

interface ITicketAccessProfile {
  readonly email: string;
  readonly displayName: string;
  readonly isActive: boolean;
  readonly roles: readonly string[];
  readonly permittedRegions: readonly string[];
  readonly permittedSupportProjectIds: readonly number[];
  readonly skillIds: readonly number[];
}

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
      const regions = new Map(rows.map((row) => [Number(row.Id), typeof row.Region === "string" && row.Region.trim() ? row.Region.trim() : undefined]));
      missingIds.forEach((id) => this.regionRequests.set(id, Promise.resolve(regions.get(id))));
    }
    const values = await Promise.all(ids.map((id) => this.regionForCustomer(id)));
    return new Map(ids.map((id, index) => [id, values[index]] as [number, string | undefined]));
  }
}

interface ITicketAuthorizationSnapshot {
  readonly actorEmail: string;
  readonly readAllowed: boolean;
  readonly assignAllowed: boolean;
  readonly readScope: EffectiveDataScopeExpression;
  readonly assignScope: EffectiveDataScopeExpression;
  readonly resolvedAt: number;
}

/**
 * TKT authorization adapter. Permission grants and data scopes are resolved
 * from the same SharePoint ADM repositories used by REP; no TSS_Employees
 * role is treated as an authorization grant here.
 */
export class SharePointTicketAccessGateway implements ITicketAccessGateway {
  private readonly authorizationService: AuthorizationService;
  private readonly teamMembershipProvider: SupportOrganizationTeamMembershipProvider;
  private readonly authorizationPolicy = new AuthorizationPolicy();
  private readonly scopeResourceResolver: TicketScopeResourceResolver;
  private readonly snapshots = new Map<string, Promise<ITicketAuthorizationSnapshot>>();

  public constructor(context: WebPartContext) {
    const isSharePointLive = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "sharepoint";
    const actionRepo = isSharePointLive
      ? new SharePointPermissionActionRepository(context)
      : new MockPermissionActionRepository();
    const setRepo = isSharePointLive
      ? new SharePointPermissionSetRepository(context)
      : new MockPermissionSetRepository();
    const assignmentRepo = isSharePointLive
      ? new SharePointPermissionAssignmentRepository(context)
      : new MockPermissionAssignmentRepository();
    const teamRepo = isSharePointLive
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    this.authorizationService = new AuthorizationService(actionRepo, setRepo, assignmentRepo);
    this.teamMembershipProvider = new SupportOrganizationTeamMembershipProvider(teamRepo);
    this.scopeResourceResolver = new TicketScopeResourceResolver(context);
  }

  public async getAccess(email: string): Promise<ITicketAccessProfile> {
    const normalized = email.trim().toLowerCase();
    const canRead = normalized.length > 0 && await this.canPerform({ userId: normalized, email: normalized, roles: [] }, undefined, "ticket.read");
    return {
      email: normalized,
      displayName: "",
      isActive: canRead,
      roles: [],
      permittedRegions: [],
      permittedSupportProjectIds: [],
      skillIds: [],
    };
  }

  public async canCreate(actor: ITicketActor): Promise<boolean> {
    return this.canPerform(actor, undefined, "ticket.create");
  }

  public async canUpdate(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean> {
    return this.canPerform(actor, ticket, "ticket.assign");
  }

  public async canRead(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean> {
    return this.canPerform(actor, ticket, "ticket.read");
  }

  public async canReadMany(actor: ITicketActor, tickets: readonly ITicketReadModel[]): Promise<readonly boolean[]> {
    const startedAt = Date.now();
    const snapshot = await this.snapshotFor(actor.email);
    const regions = await this.scopeResourceResolver.regionsForCustomers(tickets.map((ticket) => ticket.customerId));
    const decisions = tickets.map((ticket) => this.isAllowed(ticket, snapshot.readScope, snapshot.actorEmail, regions.get(ticket.customerId)));
    this.trace({
      actionCode: "ticket.read",
      actorEmail: snapshot.actorEmail,
      snapshotResolvedAt: snapshot.resolvedAt,
      sharePointItemCount: tickets.length,
      allowedItemCount: decisions.filter(Boolean).length,
      deniedItemCount: decisions.filter((value) => !value).length,
      regionBatchCount: regions.size,
      durationMs: Date.now() - startedAt,
    });
    return decisions;
  }

  public async canPerform(
    actor: ITicketActor,
    ticket: ITicketReadModel | undefined,
    actionCode: string,
  ): Promise<boolean> {
    if (!actor.email.trim()) {
      this.trace({ actionCode, actorEmail: actor.email, allowed: false, reason: "MISSING_ACTOR_EMAIL" });
      return false;
    }
    const snapshot = await this.snapshotFor(actor.email);
    const isRead = actionCode === "ticket.read";
    const scope = isRead ? snapshot.readScope : snapshot.assignScope;
    const granted = isRead ? snapshot.readAllowed : actionCode === "ticket.assign" ? snapshot.assignAllowed : await this.actionAllowed(actor.email, actionCode);
    if (!granted) {
      this.trace({
        actionCode,
        actorEmail: snapshot.actorEmail,
        allowed: false,
        decision: "denied",
        scope: this.scopeTrace(scope),
        reason: scope.issues.length > 0 ? "INVALID_DATA_SCOPE" : "ACTION_NOT_GRANTED",
      });
      return false;
    }
    if (!ticket) {
      this.trace({ actionCode, actorEmail: snapshot.actorEmail, allowed: true, decision: "granted", scope: this.scopeTrace(scope), snapshotResolvedAt: snapshot.resolvedAt });
      return true;
    }
    const resource = {
      id: ticket.id,
      regionKey: await this.scopeResourceResolver.regionForCustomer(ticket.customerId),
      assignedTeamKey: ticket.assignedTeamKey,
      projectKey: ticket.projectSnapshot?.code,
      customerKey: ticket.customerSnapshot?.code,
      createdByEmail: ticket.createdByEmail,
      primaryAssigneeEmail: ticket.primaryAssigneeId,
    };
    const allowed = this.authorizationPolicy.isResourceAllowed(resource, scope, snapshot.actorEmail);
    this.trace({
      actionCode,
      actorEmail: snapshot.actorEmail,
      allowed,
      decision: "granted",
      scope: this.scopeTrace(scope),
      ticket: { id: ticket.id, code: ticket.ticketCode, ...resource },
      reason: allowed ? "ALLOWED" : "DATA_SCOPE_DENIED",
    });
    return allowed;
  }

  private async snapshotFor(email: string): Promise<ITicketAuthorizationSnapshot> {
    const userEmail = email.trim().toLowerCase();
    const existing = this.snapshots.get(userEmail);
    if (existing) return existing;
    const request = this.resolveSnapshot(userEmail);
    this.snapshots.set(userEmail, request);
    return request;
  }

  private async resolveSnapshot(userEmail: string): Promise<ITicketAuthorizationSnapshot> {
    const context = await this.principalContext(userEmail);
    if (!context) throw new Error("TKT_RBAC_ACTOR_REQUIRED");
    const evaluations = await this.authorizationService.evaluateActions(context, ["ticket.read", "ticket.assign"]);
    const read = evaluations["ticket.read"];
    const assign = evaluations["ticket.assign"];
    return {
      actorEmail: context.userEmail,
      readAllowed: read.decision === "granted" && read.effectiveScope.issues.length === 0,
      assignAllowed: assign.decision === "granted" && assign.effectiveScope.issues.length === 0,
      readScope: read.effectiveScope,
      assignScope: assign.effectiveScope,
      resolvedAt: Date.now(),
    };
  }

  private async actionAllowed(email: string, actionCode: string): Promise<boolean> {
    const context = await this.principalContext(email);
    if (!context) return false;
    const evaluation = await this.authorizationService.evaluateAction(context, actionCode);
    return evaluation.decision === "granted" && evaluation.effectiveScope.issues.length === 0;
  }

  private isAllowed(ticket: ITicketReadModel, scope: EffectiveDataScopeExpression, actorEmail: string, regionKey?: string): boolean {
    return this.authorizationPolicy.isResourceAllowed({
      id: ticket.id, regionKey, assignedTeamKey: ticket.assignedTeamKey,
      projectKey: ticket.projectSnapshot?.code, customerKey: ticket.customerSnapshot?.code,
      createdByEmail: ticket.createdByEmail, primaryAssigneeEmail: ticket.primaryAssigneeId,
    }, scope, actorEmail);
  }

  private scopeTrace(scope: { all: boolean; isSystemAdmin: boolean; keyedScopes: unknown; dynamicScopes: unknown; sources: unknown; issues: unknown }): object {
    return {
      all: scope.all,
      isSystemAdmin: scope.isSystemAdmin,
      keyedScopes: scope.keyedScopes,
      dynamicScopes: scope.dynamicScopes,
      sources: scope.sources,
      issues: scope.issues,
    };
  }

  private trace(value: object): void {
    console.info("[TKT_RBAC_TRACE]", JSON.stringify(value));
  }

  private async principalContext(email: string) {
    const userEmail = email.trim().toLowerCase();
    if (!userEmail) return undefined;
    const teams = await this.teamMembershipProvider.getActiveTeamsForUser({
      id: userEmail,
      email: userEmail,
      displayName: userEmail,
      status: "active",
    });
    return {
      userEmail,
      m365GroupIds: [] as string[],
      supportTeamKeys: teams.map((team) => team.key),
      isSiteAdminFallback: false,
    };
  }
}
