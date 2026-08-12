import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import { AuthorizationService } from "@features/supportAccess/services";
import { AuthorizationPolicy } from "@features/supportAccess/domain/policies";
import type {
  IAuthorizationPrincipalContext,
  IDataScopeResourceSnapshot,
} from "@features/supportAccess/domain/models";
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import { SharePointSupportTeamRepository, SupportTeamRepositoryMock } from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";

import { SLA_PERMISSION_ACTION_CODE_LIST } from "../constants";
import type { ISlaRuntimeAccess } from "../models/ISlaRuntimeAccess";

export class SlaRuntimeAccessResolver {
  private readonly authorizationService: AuthorizationService;
  private readonly teamMembershipProvider: SupportOrganizationTeamMembershipProvider;
  private readonly authorizationPolicy = new AuthorizationPolicy();

  public constructor(context: WebPartContext) {
    const isSharePointLive = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "sharepoint";
    this.authorizationService = new AuthorizationService(
      isSharePointLive ? new SharePointPermissionActionRepository(context) : new MockPermissionActionRepository(),
      isSharePointLive ? new SharePointPermissionSetRepository(context) : new MockPermissionSetRepository(),
      isSharePointLive ? new SharePointPermissionAssignmentRepository(context) : new MockPermissionAssignmentRepository(),
    );
    this.teamMembershipProvider = new SupportOrganizationTeamMembershipProvider(
      isSharePointLive ? new SharePointSupportTeamRepository(context) : new SupportTeamRepositoryMock(),
    );
  }

  public async resolve(userEmail: string): Promise<ISlaRuntimeAccess> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    try {
      if (!normalizedEmail) throw new Error("SLA_PERMISSION_DENIED");
      const teams = await this.teamMembershipProvider.getActiveTeamsForUser({
        id: normalizedEmail, email: normalizedEmail, displayName: normalizedEmail, status: "active",
      });
      const context: IAuthorizationPrincipalContext = {
        userEmail: normalizedEmail, m365GroupIds: [], supportTeamKeys: teams.map((team) => team.key),
      };
      const evaluations = await this.authorizationService.evaluateActions(context, SLA_PERMISSION_ACTION_CODE_LIST);
      const permissionSetCodes = Array.from(new Set(
        Object.keys(evaluations).reduce<string[]>((codes, actionCode) => {
          const sources = evaluations[actionCode]?.sources || [];
          sources.forEach((source) => {
            if (source.permissionSetCode && codes.indexOf(source.permissionSetCode) < 0) {
              codes.push(source.permissionSetCode);
            }
          });
          return codes;
        }, []),
      ));
      console.info("[SLA_RUNTIME_ACCESS_EVALUATED]", JSON.stringify({
        timestamp: new Date().toISOString(),
        userEmail: normalizedEmail,
        supportTeamKeys: context.supportTeamKeys,
        actions: SLA_PERMISSION_ACTION_CODE_LIST.map((actionCode) => ({
          actionCode,
          decision: evaluations[actionCode]?.decision || "indeterminate",
          effectiveScope: evaluations[actionCode]?.effectiveScope,
          sources: evaluations[actionCode]?.sources,
        })),
      }));
      return {
        context,
        evaluations,
        permissionSetCodes,
        can: (actionCode: string): boolean => {
          const evaluation = evaluations[actionCode];
          return evaluation?.decision === "granted" && evaluation.issues.length === 0;
        },
        isResourceAllowed: (actionCode: string, resource: IDataScopeResourceSnapshot): boolean => {
          const evaluation = evaluations[actionCode];
          return Boolean(
            evaluation &&
            evaluation.decision === "granted" &&
            evaluation.issues.length === 0 &&
            this.authorizationPolicy.isResourceAllowed(
              resource,
              evaluation.effectiveScope,
              normalizedEmail,
            ),
          );
        },
      };
    } catch (caught) {
      const error = caught instanceof Error ? caught : new Error(String(caught));
      console.error("[SLA_RUNTIME_ACCESS_RESOLVE_FAILED]", JSON.stringify({
        timestamp: new Date().toISOString(),
        userEmail: normalizedEmail,
        error: { name: error.name, message: error.message, stack: error.stack },
      }));
      throw caught;
    }
  }
}
