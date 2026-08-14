import {
  DEFAULT_TSS_ROUTE_PATH,
  TSS_ROUTE_MODULES,
  combineTssRouteModules,
  type ITssRouteMeta,
  type TssRouteKey,
} from "@core/config/tssRoutes";
import {
  FRM_ROUTE_DEFINITIONS,
  type IFrmRouteDefinition,
} from "@features/dynamicForms/routes/frmRouteDefinitions";

export type FrmRouteKey = IFrmRouteDefinition["key"];
export type AppRouteKey = TssRouteKey | FrmRouteKey;
export type IRouteMeta = ITssRouteMeta<AppRouteKey>;

interface IFrmRoutePresentation {
  icon: string;
  description: string;
  navigationOrder: number;
}

const FRM_ROUTE_PRESENTATION: Readonly<
  Record<FrmRouteKey, IFrmRoutePresentation>
> = {
  frmTemplates: {
    icon: "FormLibrary",
    description: "Quản lý các phiên bản mẫu biểu mẫu động.",
    navigationOrder: 8,
  },
  frmTemplateDesigner: {
    icon: "Edit",
    description: "Cấu hình trường cho một phiên bản mẫu biểu mẫu.",
    navigationOrder: 13,
  },
  frmEmailTemplates: {
    icon: "Mail",
    description: "Quản lý các phiên bản mẫu email và biến an toàn.",
    navigationOrder: 14,
  },
  frmTemplatePreview: {
    icon: "View",
    description: "Xem trước mẫu biểu mẫu bằng dữ liệu yêu cầu mẫu.",
    navigationOrder: 15,
  },
};

export const FRM_APP_ROUTES: readonly ITssRouteMeta<FrmRouteKey>[] =
  FRM_ROUTE_DEFINITIONS.map((definition) => ({
    key: definition.key,
    path: definition.path,
    label: definition.label,
    icon: FRM_ROUTE_PRESENTATION[definition.key].icon,
    description: FRM_ROUTE_PRESENTATION[definition.key].description,
    navigationOrder:
      FRM_ROUTE_PRESENTATION[definition.key].navigationOrder,
    showInNavigation: definition.navigable,
    activePaths: definition.key === "frmTemplates" ? ["/admin/email-templates"] : undefined,
  }));

const APP_ROUTE_MODULES = [
  ...TSS_ROUTE_MODULES.filter((module) => module.key !== "frm"),
  {
    key: "frm" as const,
    routes: FRM_APP_ROUTES,
  },
];

export const ROUTES: readonly IRouteMeta[] =
  combineTssRouteModules(APP_ROUTE_MODULES) as readonly IRouteMeta[];

export const DEFAULT_ROUTE_PATH = DEFAULT_TSS_ROUTE_PATH;

export const getNavigableRoutes = (): readonly IRouteMeta[] =>
  ROUTES
    // Ticket intake remains a valid deep-link and is opened by the Queue CTA.
    // It is intentionally not a persistent sidebar destination.
    .filter(
      (route) => route.showInNavigation !== false && route.key !== "ticketIntake",
    )
    .slice()
    .sort((left, right) => left.navigationOrder - right.navigationOrder);
