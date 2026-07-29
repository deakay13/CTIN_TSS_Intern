import { ADM_ROUTE_MODULE, type AdmRouteKey } from "./tssRoutes/modules/admRoutes";
import { FRM_ROUTE_MODULE, type FrmRouteKey } from "./tssRoutes/modules/frmRoutes";
import { MDM_ROUTE_MODULE, type MdmRouteKey } from "./tssRoutes/modules/mdmRoutes";
import { PLATFORM_ROUTE_MODULE, type PlatformRouteKey } from "./tssRoutes/modules/platformRoutes";
import { SLA_ROUTE_MODULE, type SlaRouteKey } from "./tssRoutes/modules/slaRoutes";
import type { ITssRouteMeta, ITssRouteModule, TssModuleKey } from "./tssRoutes/types";

export type TssRouteKey =
  | PlatformRouteKey
  | AdmRouteKey
  | MdmRouteKey
  | SlaRouteKey
  | FrmRouteKey;

export type { ITssRouteMeta, ITssRouteModule, TssModuleKey };

export const TSS_ROUTE_MODULES: readonly ITssRouteModule<TssRouteKey>[] = [
  PLATFORM_ROUTE_MODULE,
  ADM_ROUTE_MODULE,
  MDM_ROUTE_MODULE,
  SLA_ROUTE_MODULE,
  FRM_ROUTE_MODULE,
];

export const combineTssRouteModules = (
  modules: readonly ITssRouteModule<string>[],
): readonly ITssRouteMeta[] => {
  const routeKeys: Record<string, boolean> = {};
  const routePaths: Record<string, boolean> = {};
  const routes: ITssRouteMeta[] = [];

  modules.forEach((module) => {
    module.routes.forEach((route) => {
      if (routeKeys[route.key]) {
        throw new Error(`Duplicate TSS route key '${route.key}'.`);
      }
      if (routePaths[route.path]) {
        throw new Error(`Duplicate TSS route path '${route.path}'.`);
      }

      routeKeys[route.key] = true;
      routePaths[route.path] = true;
      routes.push(route);
    });
  });

  return routes;
};

export const TSS_ROUTES: readonly ITssRouteMeta<TssRouteKey>[] =
  combineTssRouteModules(TSS_ROUTE_MODULES) as readonly ITssRouteMeta<TssRouteKey>[];

export const DEFAULT_TSS_ROUTE_PATH = "/";

export const getNavigableTssRoutes = (): readonly ITssRouteMeta<TssRouteKey>[] =>
  TSS_ROUTES
    .filter((route) => route.showInNavigation !== false)
    .slice()
    .sort((left, right) => left.navigationOrder - right.navigationOrder);
