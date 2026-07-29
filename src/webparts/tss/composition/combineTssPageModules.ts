import type * as React from "react";

import type { ITssRouteMeta, TssModuleKey } from "@core/config/tssRoutes";

export interface ITssPageModule<TKey extends string = string> {
  key: TssModuleKey;
  pages: Readonly<Partial<Record<TKey, React.ReactNode>>>;
}

export interface ITssResolvedPage<TKey extends string = string> {
  route: ITssRouteMeta<TKey>;
  element: React.ReactNode;
}

export const combineTssPageModules = <TKey extends string>(
  modules: readonly ITssPageModule<string>[],
  routes: readonly ITssRouteMeta<TKey>[],
): readonly ITssResolvedPage<TKey>[] => {
  const knownRouteKeys: Record<string, boolean> = {};
  const pageElements: Record<string, React.ReactNode> = {};

  routes.forEach((route) => {
    knownRouteKeys[route.key] = true;
  });

  modules.forEach((module) => {
    Object.keys(module.pages).forEach((routeKey) => {
      if (!knownRouteKeys[routeKey]) {
        throw new Error(`Unknown TSS page registration for route '${routeKey}'.`);
      }
      if (Object.prototype.hasOwnProperty.call(pageElements, routeKey)) {
        throw new Error(`Duplicate TSS page registration for route '${routeKey}'.`);
      }

      pageElements[routeKey] = module.pages[routeKey];
    });
  });

  return routes.map((route) => {
    if (!Object.prototype.hasOwnProperty.call(pageElements, route.key)) {
      throw new Error(`Missing TSS page registration for route '${route.key}'.`);
    }

    return {
      route,
      element: pageElements[route.key],
    };
  });
};
