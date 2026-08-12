import type { IAuthorizationPrincipalContext } from "@features/supportAccess/domain/models";
import type { IEffectivePermissionEvaluation } from "@features/supportAccess/domain/models";
import type { IDataScopeResourceSnapshot } from "@features/supportAccess/domain/models";

export interface ISlaRuntimeAccess {
  readonly context: IAuthorizationPrincipalContext;
  readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>;
  /** Permission sets that contributed the evaluated SLA actions. */
  readonly permissionSetCodes?: readonly string[];
  can(actionCode: string): boolean;
  /** Evaluates an already-resolved action against a concrete SLA resource. */
  isResourceAllowed?: (actionCode: string, resource: IDataScopeResourceSnapshot) => boolean;
}
