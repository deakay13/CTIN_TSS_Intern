import type {
  FrmPermission,
  IFrmAuthorizationPort,
  IFrmAuthorizationScopeReference,
  IFrmRuntimeAuthorizationContext,
} from "../../contracts/IFrmAuthorizationPort";

/**
 * Older local fakes implement only the action capability. The optional scope
 * hooks let those fakes remain valid while the live adapter enforces DataScope.
 */
export const isFrmScopeAllowed = (
  authorization: IFrmAuthorizationPort,
  permission: FrmPermission,
  scope: IFrmAuthorizationScopeReference,
): boolean => authorization.canAccessScope
  ? authorization.canAccessScope(permission, scope)
  : true;

export const isFrmRuntimeContextAllowed = (
  authorization: IFrmAuthorizationPort,
  permission: FrmPermission,
  context: IFrmRuntimeAuthorizationContext,
): boolean => authorization.canAccessRuntimeContext
  ? authorization.canAccessRuntimeContext(permission, context)
  : true;
