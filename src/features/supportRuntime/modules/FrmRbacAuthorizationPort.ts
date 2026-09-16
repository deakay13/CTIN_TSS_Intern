import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_FRM_DATA_SOURCE } from "@config/EnvConfig";
import { AuthorizationService } from "@features/supportAccess/services";
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import {
  FRM_PERMISSION_ACTION_CODES,
  PERMISSION_ACTION_CODES,
} from "@features/supportAccess/constants";
import type {
  IAuthorizationPrincipalContext,
  IEffectivePermissionEvaluation,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from "@features/supportAccess/domain/models";
import {
  SharePointSupportTeamRepository,
  SupportTeamRepositoryMock,
} from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";
import type {
  FrmPermission,
  IFrmAuthorizationPort,
  IFrmAuthorizationScopeReference,
  IFrmRuntimeAuthorizationContext,
} from "@features/dynamicForms/contracts/IFrmAuthorizationPort";

export const FRM_PERMISSION_TO_ACTION_CODE: Record<FrmPermission, string> = {
  ViewTemplates: PERMISSION_ACTION_CODES.FRM_TEMPLATE_VIEW,
  ManageTemplates: PERMISSION_ACTION_CODES.FRM_TEMPLATE_MANAGE,
  PublishTemplates: PERMISSION_ACTION_CODES.FRM_TEMPLATE_PUBLISH,
  UseRuntimeForms: PERMISSION_ACTION_CODES.FRM_RUNTIME_USE,
};

export interface IFrmRbacAuthorizationDependencies {
  readonly authorizationService: Pick<AuthorizationService, "evaluateActions">;
  readonly teamMembershipProvider: Pick<ISupportTeamMembershipProvider, "getActiveTeamsForUser">;
}

const createDependencies = (
  context: WebPartContext,
): IFrmRbacAuthorizationDependencies => {
  const isSharePointLive = String(ENV_TSS_FRM_DATA_SOURCE).trim().toLowerCase() === "sharepoint";
  const actionRepository = isSharePointLive
    ? new SharePointPermissionActionRepository(context)
    : new MockPermissionActionRepository();
  const permissionSetRepository = isSharePointLive
    ? new SharePointPermissionSetRepository(context)
    : new MockPermissionSetRepository();
  const assignmentRepository = isSharePointLive
    ? new SharePointPermissionAssignmentRepository(context)
    : new MockPermissionAssignmentRepository();
  const teamRepository = isSharePointLive
    ? new SharePointSupportTeamRepository(context)
    : new SupportTeamRepositoryMock();

  return {
    authorizationService: new AuthorizationService(
      actionRepository,
      permissionSetRepository,
      assignmentRepository,
    ),
    teamMembershipProvider: new SupportOrganizationTeamMembershipProvider(teamRepository),
  };
};

const isFrmDiagnosticsEnabled = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("tssDebug") === "1"
      || window.localStorage.getItem("tss.debug") === "1";
  } catch {
    return false;
  }
};

/** Concrete FRM RBAC adapter composed beside the runtime, like REP's resolver. */
export default class FrmRbacAuthorizationPort implements IFrmAuthorizationPort {
  private readonly dependencies: IFrmRbacAuthorizationDependencies;
  private readonly grantedPermissions = new Set<FrmPermission>();
  private readonly effectiveScopes = new Map<FrmPermission, IEffectivePermissionEvaluation["effectiveScope"]>();
  private principalEmail = "";

  public constructor(
    context: WebPartContext,
    dependencies: IFrmRbacAuthorizationDependencies = createDependencies(context),
    private readonly diagnosticsEnabled: () => boolean = isFrmDiagnosticsEnabled,
  ) {
    this.dependencies = dependencies;
  }

  public async load(email: string): Promise<void> {
    this.grantedPermissions.clear();
    this.effectiveScopes.clear();
    const principalEmail = email.trim().toLowerCase();
    this.principalEmail = principalEmail;
    if (!principalEmail) return;

    const user: IPermissionPreviewUser = {
      id: principalEmail,
      email: principalEmail,
      displayName: principalEmail,
      status: "active",
    };
    const teams = await this.dependencies.teamMembershipProvider.getActiveTeamsForUser(user);
    const context: IAuthorizationPrincipalContext = {
      userEmail: principalEmail,
      m365GroupIds: [],
      supportTeamKeys: teams.map((team) => team.key),
      isSiteAdminFallback: false,
    };
    const evaluations = await this.dependencies.authorizationService.evaluateActions(
      context,
      FRM_PERMISSION_ACTION_CODES as readonly string[],
    );

    (Object.keys(FRM_PERMISSION_TO_ACTION_CODE) as FrmPermission[]).forEach((permission) => {
      const evaluation: IEffectivePermissionEvaluation | undefined =
        evaluations[FRM_PERMISSION_TO_ACTION_CODE[permission]];
      if (evaluation) this.effectiveScopes.set(permission, evaluation.effectiveScope);
      // Match REP's fail-closed projection: only an explicit grant with a
      // clean DataScope evaluation becomes an application capability.
      if (evaluation?.decision === "granted" && evaluation.issues.length === 0) {
        this.grantedPermissions.add(permission);
      }
    });

    if (this.diagnosticsEnabled()) console.info("[FRM_RUNTIME_ACCESS_RESOLVED]", JSON.stringify({
      timestamp: new Date().toISOString(),
      userEmail: principalEmail,
      supportTeamKeys: context.supportTeamKeys,
      permissions: (Object.keys(FRM_PERMISSION_TO_ACTION_CODE) as FrmPermission[]).map((permission) => {
        const actionCode = FRM_PERMISSION_TO_ACTION_CODE[permission];
        const evaluation = evaluations[actionCode];
        return {
          permission,
          actionCode,
          allowed: this.grantedPermissions.has(permission),
          decision: evaluation?.decision || "missing",
          sources: (evaluation?.sources || []).map((source) => ({
            assignmentId: source.assignmentId,
            principalType: source.principalType,
            principalKey: source.principalKey,
            permissionSetCode: source.permissionSetCode,
          })),
          issueCodes: (evaluation?.issues || []).map((issue) => issue.code),
        };
      }),
    }));
  }

  public async refresh(): Promise<void> {
    await this.load(this.principalEmail);
  }

  public can(permission: FrmPermission): boolean {
    return this.grantedPermissions.has(permission);
  }

  public canAccessScope(
    permission: FrmPermission,
    scope: IFrmAuthorizationScopeReference,
  ): boolean {
    if (!this.can(permission)) return false;
    const effectiveScope = this.effectiveScopes.get(permission);
    if (!effectiveScope) return false;
    if (effectiveScope.all || effectiveScope.isSystemAdmin) return true;

    const scopeType = scope.type.trim();
    if (scopeType === "Default") return true;
    if (scopeType !== "Customer" && scopeType !== "Project") return false;

    const keys = scopeType === "Customer"
      ? effectiveScope.keyedScopes.Customer
      : effectiveScope.keyedScopes.Project;
    return this.hasKey(keys, scope.valueKey);
  }

  public canAccessRuntimeContext(
    permission: FrmPermission,
    context: IFrmRuntimeAuthorizationContext,
  ): boolean {
    if (!this.can(permission)) return false;
    const effectiveScope = this.effectiveScopes.get(permission);
    if (!effectiveScope) return false;
    if (effectiveScope.all || effectiveScope.isSystemAdmin) return true;
    if (context.authorizationScope) {
      return this.canAccessScope(permission, context.authorizationScope);
    }

    return this.hasKey(effectiveScope.keyedScopes.Project, context.projectKey)
      || this.hasKey(effectiveScope.keyedScopes.Customer, context.customerKey);
  }

  private hasKey(keys: readonly string[] | undefined, value: string | undefined): boolean {
    const normalizedValue = value?.trim().toLowerCase();
    if (!normalizedValue) return false;
    return (keys || []).some((key) => key.trim().toLowerCase() === normalizedValue);
  }
}
