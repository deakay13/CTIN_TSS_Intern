export type FrmPermission =
  | "ViewTemplates"
  | "ManageTemplates"
  | "PublishTemplates"
  | "UseRuntimeForms";

export interface IFrmAuthorizationPort {
  can(permission: FrmPermission): boolean;
}
