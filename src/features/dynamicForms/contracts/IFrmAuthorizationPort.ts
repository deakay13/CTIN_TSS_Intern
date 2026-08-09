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
  customerKey?: string;
  projectKey?: string;
  ticketTypeKey?: string;
  severityCode?: string;
  statusKey?: string;
}

export interface IFrmAuthorizationPort {
  can(permission: FrmPermission): boolean;
  canAccessScope?(
    permission: FrmPermission,
    scope: IFrmAuthorizationScopeReference,
  ): boolean;
  canAccessRuntimeContext?(
    permission: FrmPermission,
    context: IFrmRuntimeAuthorizationContext,
  ): boolean;
}
