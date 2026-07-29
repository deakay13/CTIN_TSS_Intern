import type { ITssRouteModule } from "../types";

/**
 * Owner: feature/sla-management.
 * AI scope: register SLA routes here; do not edit another module route file.
 */
export type SlaRouteKey = "slaPolicies";

export const SLA_ROUTE_MODULE: ITssRouteModule<SlaRouteKey> = {
  key: "sla",
  routes: [
    { key: "slaPolicies", path: "/sla-policies", label: "Chính sách SLA", icon: "Timer", description: "Mục tiêu và lịch phục vụ.", navigationOrder: 8 },
  ],
};
