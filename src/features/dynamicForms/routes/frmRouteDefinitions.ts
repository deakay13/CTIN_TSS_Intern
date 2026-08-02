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
    label: "Mẫu biểu mẫu",
    navigable: true,
  },
  {
    key: "frmTemplateDesigner",
    path: "/admin/form-templates/:templateCode/:version",
    label: "Thiết kế trường",
    navigable: false,
  },
  {
    key: "frmEmailTemplates",
    path: "/admin/email-templates",
    label: "Mẫu email",
    navigable: false,
  },
  {
    key: "frmTemplatePreview",
    path: "/admin/form-templates/:templateCode/:version/preview",
    label: "Xem trước",
    navigable: false,
  },
];
