export interface IFrmRouteDefinition {
  key:
    | "frmTemplates"
    | "frmTemplateDesigner"
    | "frmEmailTemplates"
    | "frmTemplatePreview";
  path: string;
  label: string;
  navigable: boolean;
}

export const FRM_ROUTE_DEFINITIONS: readonly IFrmRouteDefinition[] = [
  {
    key: "frmTemplates",
    path: "/admin/form-templates",
    label: "Form Templates",
    navigable: true,
  },
  {
    key: "frmTemplateDesigner",
    path: "/admin/form-templates/:templateCode/:version",
    label: "Field Designer",
    navigable: false,
  },
  {
    key: "frmEmailTemplates",
    path: "/admin/email-templates",
    label: "Email Templates",
    navigable: true,
  },
  {
    key: "frmTemplatePreview",
    path: "/admin/form-templates/:templateCode/:version/preview",
    label: "Preview",
    navigable: false,
  },
];
