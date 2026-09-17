export type FrmPermission =
  | "ViewTemplates"
  | "ManageTemplates"
  | "PublishTemplates"
  | "UseRuntimeForms";

export interface IFrmAuthorizationScopeReference {
  type: string;
  valueKey?: string;
}

export interface IFrmRuntimeAuthorizationContext {
  authorizationScope?: IFrmAuthorizationScopeReference;
  customerKey?: string;
  projectKey?: string;
  ticketTypeKey?: string;
  severityCode?: string;
  statusKey?: string;
}

export interface IFrmAuthorizationPort {
  can(permission: FrmPermission): boolean;
  /** Reloads the current principal's grants before a consequential runtime submit. */
  refresh?(): Promise<void>;
  canAccessScope?(
    permission: FrmPermission,
    scope: IFrmAuthorizationScopeReference,
  ): boolean;
  canAccessRuntimeContext?(
    permission: FrmPermission,
    context: IFrmRuntimeAuthorizationContext,
  ): boolean;
}
