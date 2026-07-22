import type * as React from "react";

import { ROUTES, type TssRouteKey } from "@webparts/tss/routing/routes";

export type IRouteElements = Readonly<Record<TssRouteKey, React.ReactNode>>;

export const routes = (elements: IRouteElements) =>
  ROUTES.map((route) => ({ route, element: elements[route.key] }));
