import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_DATA_SOURCE, ENV_TSS_REPORT_EXPORT_SYNC_ROW_LIMIT } from "@config/EnvConfig";
import {
  REPORT_PERMISSION_ACTION_CODE_LIST,
  createReportRuntimeAccess,
  parseReportExportSynchronousRowLimit,
  type IReportAuthorizationDecision,
  type IReportAuthorizationSnapshot,
  type IReportDataScopeGrant,
  type IReportEffectiveDataScope,
  type IReportRuntimeAccess,
  type ReportPermissionActionCode,
} from "@features/reporting";
import { ReportSharedScopeToken } from "@features/reporting/services/ReportSharedScopeToken";
import { ReportSharedScopeOptionFactory } from "@features/reporting/services/ReportSharedScopeOptionFactory";
import {
  AuthorizationService,
} from "@features/supportAccess/services";
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import {
  SharePointSupportTeamRepository,
  SupportTeamRepositoryMock,
} from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";

interface IAuthorizationEvaluation {
  readonly decision: "granted" | "denied" | "indeterminate";
  readonly effectiveScope: {
    readonly all: boolean;
    readonly isSystemAdmin: boolean;
    readonly keyedScopes: {
      readonly Region?: readonly string[];
      readonly Customer?: readonly string[];
      readonly Project?: readonly string[];
      readonly Team?: readonly string[];
    };
    readonly dynamicScopes: readonly string[];
    readonly sources: readonly {
      readonly permissionSetCode: string;
      readonly grantedScopeType: string;
      readonly grantedKeys?: readonly string[];
    }[];
    readonly issues: readonly unknown[];
  };
}

const normalizeValues = (values: readonly string[] | undefined): readonly string[] =>
  Array.from(new Set((values || []).map((value) => value.trim()).filter(Boolean))).sort();

const isReportScopeType = (value: string): value is IReportDataScopeGrant["scopeType"] => (
  ["All", "Region", "Customer", "Project", "Team", "Own", "Assigned", "Participating"] as readonly string[]
).indexOf(value) >= 0;

const createFingerprint = async (scope: Omit<IReportEffectiveDataScope, "fingerprint">): Promise<string> => {
  const normalized = JSON.stringify({
    actorEmail: scope.actorEmail,
    all: scope.all,
    regions: scope.regions,
    customers: scope.customers,
    projects: scope.projects,
    teams: scope.teams,
    own: scope.own,
    assigned: scope.assigned,
    participating: scope.participating,
    grants: scope.grants.map((grant) => ({
      permissionSetCode: grant.permissionSetCode,
      scopeType: grant.scopeType,
      keys: grant.keys,
    })),
  });
  const token = await new ReportSharedScopeToken().create({
    permissionSetCode: "scope",
    scopeType: "All",
    keys: [normalized],
  });
  return token;
};

const projectScope = async (
  evaluation: IAuthorizationEvaluation,
  actorEmail: string,
): Promise<IReportEffectiveDataScope> => {
  const rawGrants = evaluation.effectiveScope.sources.map((source) => ({
    permissionSetCode: source.permissionSetCode.trim(),
    scopeType: source.grantedScopeType.trim(),
    keys: normalizeValues(source.grantedKeys),
  }));
  const hasInvalidGrant = evaluation.effectiveScope.issues.length > 0 || rawGrants.some(
    (grant) => !grant.permissionSetCode || !isReportScopeType(grant.scopeType),
  );
  if (hasInvalidGrant || evaluation.decision !== "granted") {
    return {
      actorEmail, all: false, regions: [], customers: [], projects: [], teams: [], own: false,
      assigned: false, participating: false, grants: [], fingerprint: "denied",
    };
  }
  const grants = rawGrants as IReportDataScopeGrant[];
  const base = {
    actorEmail,
    all: evaluation.effectiveScope.all || evaluation.effectiveScope.isSystemAdmin || grants.some((grant) => grant.scopeType === "All"),
    regions: normalizeValues(evaluation.effectiveScope.keyedScopes.Region),
    customers: normalizeValues(evaluation.effectiveScope.keyedScopes.Customer),
    projects: normalizeValues(evaluation.effectiveScope.keyedScopes.Project),
    teams: normalizeValues(evaluation.effectiveScope.keyedScopes.Team),
    own: evaluation.effectiveScope.dynamicScopes.indexOf("Own") >= 0,
    assigned: evaluation.effectiveScope.dynamicScopes.indexOf("Assigned") >= 0,
    participating: evaluation.effectiveScope.dynamicScopes.indexOf("Participating") >= 0,
    grants,
  };
  return { ...base, fingerprint: await createFingerprint(base) };
};

export class ReportRuntimeAccessResolver {
  private readonly authorizationService: AuthorizationService;
  private readonly teamMembershipProvider: SupportOrganizationTeamMembershipProvider;
  private readonly sharedScopeToken = new ReportSharedScopeToken();
  private readonly sharedScopeOptionFactory = new ReportSharedScopeOptionFactory(this.sharedScopeToken);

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
  }

  public async resolve(userEmail: string): Promise<IReportRuntimeAccess> {
    const principalEmail = userEmail.trim().toLowerCase();
    if (!principalEmail) throw new Error("REPORT_PERMISSION_DENIED");
    const teams = await this.teamMembershipProvider.getActiveTeamsForUser({
      id: principalEmail,
      email: principalEmail,
      displayName: principalEmail,
      status: "active",
    });
    // M365 Group IDs deliberately stay empty until a real provider exists. The
    // evaluator therefore fails closed for group-only assignments.
    const evaluations = await this.authorizationService.evaluateActions({
      userEmail: principalEmail,
      m365GroupIds: [],
      supportTeamKeys: teams.map((team) => team.key),
      isSiteAdminFallback: false,
    }, REPORT_PERMISSION_ACTION_CODE_LIST);
    const decisions = {} as Record<ReportPermissionActionCode, IReportAuthorizationDecision>;
    for (const action of REPORT_PERMISSION_ACTION_CODE_LIST) {
      const scope = await projectScope(evaluations[action] as IAuthorizationEvaluation, principalEmail);
      decisions[action] = { action, allowed: scope.fingerprint !== "denied", scope };
    }
    const snapshot: IReportAuthorizationSnapshot = { principalEmail, decisions };

    const tktSupportEngineerActions = REPORT_PERMISSION_ACTION_CODE_LIST.filter(action => {
      const grants = snapshot.decisions[action]?.scope?.grants || [];
      return grants.some(g => g.permissionSetCode === "TKT_SUPPORT_ENGINEER" && g.scopeType === "Region" && g.keys.indexOf("All") >= 0);
    });
    console.log(JSON.stringify({
      event: "TSS_REP_PERMISSION_CHECK",
      timestamp: new Date().toISOString(),
      principalEmail: snapshot.principalEmail,
      teamKeys: teams.map((team) => team.key),
      tktSupportEngineerActions,
      decisions: REPORT_PERMISSION_ACTION_CODE_LIST.map((action) => {
        const decision = snapshot.decisions[action];
        return {
          action,
          allowed: decision.allowed,
          scope: decision.scope,
        };
      }),
    }, null, 2));

    const shareGrants = snapshot.decisions["report.saved_view.share"].scope.grants;
    const sharedScopeOptions = snapshot.decisions["report.saved_view.share"].allowed
      ? await this.sharedScopeOptionFactory.createMany(shareGrants)
      : [];
    const visibleSharedScopes = sharedScopeOptions.map((option) => option.key);
    return createReportRuntimeAccess(
      snapshot,
      visibleSharedScopes,
      parseReportExportSynchronousRowLimit(ENV_TSS_REPORT_EXPORT_SYNC_ROW_LIMIT),
      sharedScopeOptions,
    );
  }
}

export default ReportRuntimeAccessResolver;
