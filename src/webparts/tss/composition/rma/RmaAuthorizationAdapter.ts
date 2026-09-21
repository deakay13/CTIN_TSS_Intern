import { AuthorizationPolicy } from "@features/supportAccess/domain/policies/AuthorizationPolicy";
import type {
  IAuthorizationPrincipalContext,
  IDataScopeResourceSnapshot,
  IEffectivePermissionEvaluation,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from "@features/supportAccess/domain/models";
import type { AuthorizationService } from "@features/supportAccess/services";
import type {
  IRmaAuthorizationPort,
  IRmaAuthorizationResource,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import type { RmaPermissionActionCode } from "@features/rma/domain/RmaPermissions";

type AuthorizationEvaluator = Pick<AuthorizationService, "evaluateActions">;

const summarizeEvaluation = (evaluation: IEffectivePermissionEvaluation | undefined) => ({
  decision: evaluation?.decision || "missing",
  issues: (evaluation?.issues || []).map((issue) => issue.code),
  effectiveScope: {
    all: evaluation?.effectiveScope.all === true,
    isSystemAdmin: evaluation?.effectiveScope.isSystemAdmin === true,
    keyedScopes: evaluation?.effectiveScope.keyedScopes || {},
    dynamicScopes: evaluation?.effectiveScope.dynamicScopes || [],
    issues: (evaluation?.effectiveScope.issues || []).map((issue) => issue.code),
    sources: (evaluation?.effectiveScope.sources || []).map((source) => ({
      assignmentId: source.assignmentId,
      principalType: source.principalType,
      permissionSetCode: source.permissionSetCode,
      grantedScopeType: source.grantedScopeType,
      grantedKeys: source.grantedKeys,
    })),
  },
});

const logAuthorization = (event: string, details: unknown): void => {
  console.log(`[${event}]`, JSON.stringify(details));
};

/** RBAC v2 adapter. Every mutation gets a fresh evaluation. */
export class RmaAuthorizationAdapter implements IRmaAuthorizationPort {
  private readonly policy = new AuthorizationPolicy();

  public constructor(
    private readonly authorization: AuthorizationEvaluator,
    private readonly teamMemberships: Pick<ISupportTeamMembershipProvider, "getActiveTeamsForUser">,
    private readonly isSiteAdminFallback: boolean = false,
  ) {}

  public async evaluate(
    actorEmail: string,
    action: RmaPermissionActionCode,
    resource: IRmaAuthorizationResource,
  ): Promise<boolean> {
    const evaluations = await this.evaluateRaw(actorEmail, [action]);
    const evaluation = evaluations[action];
    const allowed = this.isAllowed(evaluation, resource, actorEmail);
    logAuthorization("RMA_AUTHORIZATION_RESOURCE", {
      action,
      ...summarizeEvaluation(evaluation),
      resource: {
        ticketId: resource.ticketId,
        customerKey: resource.customerKey || String(resource.customerId),
        projectKey: resource.projectKey || String(resource.projectId),
        assignedTeamKey: resource.assignedTeamKey,
        regionKey: resource.regionKey,
      },
      allowed,
    });
    return allowed;
  }

  /** Same RBAC decision, resolved once and applied to every resource — see interface doc. */
  public async evaluateResources(
    actorEmail: string,
    action: RmaPermissionActionCode,
    resources: readonly IRmaAuthorizationResource[],
  ): Promise<readonly boolean[]> {
    const evaluations = await this.evaluateRaw(actorEmail, [action]);
    const evaluation = evaluations[action];
    return resources.map((resource) => this.isAllowed(evaluation, resource, actorEmail));
  }

  public async evaluateMany(
    actorEmail: string,
    actions: readonly RmaPermissionActionCode[],
    resource: IRmaAuthorizationResource,
  ): Promise<Readonly<Record<RmaPermissionActionCode, boolean>>> {
    const evaluations = await this.evaluateRaw(actorEmail, actions);
    return actions.reduce<Record<RmaPermissionActionCode, boolean>>((result, action) => {
      result[action] = this.isAllowed(evaluations[action], resource, actorEmail);
      return result;
    }, {} as Record<RmaPermissionActionCode, boolean>);
  }

  public async evaluateSnapshot(
    actorEmail: string,
    actions: readonly RmaPermissionActionCode[],
  ): Promise<Readonly<Record<RmaPermissionActionCode, boolean>>> {
    const evaluations = await this.evaluateRaw(actorEmail, actions);
    return actions.reduce<Record<RmaPermissionActionCode, boolean>>((result, action) => {
      const evaluation = evaluations[action];
      const allowed = evaluation?.decision === "granted"
        && evaluation.issues.length === 0
        && evaluation.effectiveScope.issues.length === 0;
      logAuthorization("RMA_AUTHORIZATION_SNAPSHOT", {
        action,
        ...summarizeEvaluation(evaluation),
        allowed,
      });
      result[action] = allowed;
      return result;
    }, {} as Record<RmaPermissionActionCode, boolean>);
  }

  private async evaluateRaw(
    actorEmail: string,
    actions: readonly RmaPermissionActionCode[],
  ): Promise<Record<string, IEffectivePermissionEvaluation>> {
    const normalizedEmail = actorEmail.trim().toLowerCase();
    if (!normalizedEmail) return {};
    const user: IPermissionPreviewUser = {
      id: normalizedEmail,
      email: normalizedEmail,
      displayName: normalizedEmail,
      status: "active",
    };
    const teams = await this.teamMemberships.getActiveTeamsForUser(user);
    const context: IAuthorizationPrincipalContext = {
      userEmail: normalizedEmail,
      m365GroupIds: [],
      supportTeamKeys: teams
        .filter((team) => team.status === "active")
        .map((team) => team.key),
      // AuthorizationService only permits this fallback for ADM bootstrap actions.
      isSiteAdminFallback: this.isSiteAdminFallback,
    };
    return this.authorization.evaluateActions(context, actions);
  }

  private isAllowed(
    evaluation: IEffectivePermissionEvaluation | undefined,
    resource: IRmaAuthorizationResource,
    actorEmail: string,
  ): boolean {
    if (
      evaluation?.decision !== "granted"
      || evaluation.issues.length > 0
      || evaluation.effectiveScope.issues.length > 0
    ) return false;
    const snapshot: IDataScopeResourceSnapshot = {
      id: resource.ticketId,
      regionKey: resource.regionKey,
      assignedTeamKey: resource.assignedTeamKey,
      projectKey: resource.projectKey || String(resource.projectId),
      customerKey: resource.customerKey || String(resource.customerId),
      createdByEmail: resource.createdByEmail,
      primaryAssigneeEmail: resource.primaryAssigneeEmail || resource.ownerEmail,
      participantEmails: resource.participantEmails ? [...resource.participantEmails] : undefined,
    };
    return this.policy.isResourceAllowed(snapshot, evaluation.effectiveScope, actorEmail.trim().toLowerCase());
  }
}

