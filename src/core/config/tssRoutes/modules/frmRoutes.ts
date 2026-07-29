import type { ITssRouteModule } from "../types";

/**
 * Owner: feature/frm-dynamic-form.
 * AI scope: replace the empty route set when FRM has a real page; never add
 * placeholder navigation or edit another module route file.
 */
export type FrmRouteKey = never;

export const FRM_ROUTE_MODULE: ITssRouteModule<FrmRouteKey> = {
  key: "frm",
  routes: [],
};
