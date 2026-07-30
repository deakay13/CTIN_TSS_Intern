import type { ITssRouteModule } from "../types";

/**
 * Owner: feature/adm-rbac-routing.
 * AI scope: register ADM routes here; do not edit another module route file.
 */
export type AdmRouteKey = "admHub";

export const ADM_ROUTE_MODULE: ITssRouteModule<AdmRouteKey> = {
  key: "adm",
  routes: [
    { key: "admHub", path: "/adm", label: "Quản trị hệ thống (ADM)", icon: "Shield", description: "Quản lý tổ chức HTKT, định tuyến, phân quyền và phạm vi dữ liệu.", navigationOrder: 9 },
  ],
};

