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
    label: "Biểu mẫu",
    navigable: true,
  },
  {
    key: "frmTemplateDesigner",
    path: "/admin/form-templates/:templateCode/:version",
    label: "Trường biểu mẫu",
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
    label: "Bản xem trước",
    navigable: false,
  },
];
