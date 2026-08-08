import type { IAuthorizationPrincipalContext } from "@features/supportAccess/domain/models";
import type { IEffectivePermissionEvaluation } from "@features/supportAccess/domain/models";

export interface ISlaRuntimeAccess {
  readonly context: IAuthorizationPrincipalContext;
  readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>;
  can(actionCode: string): boolean;
}
