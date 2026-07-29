import type { ITssRouteModule } from "../types";

/**
 * Owner: feature/adm-rbac-routing.
 * AI scope: register ADM routes here; do not edit another module route file.
 */
export type AdmRouteKey = "staffSkills" | "supportOrganization";

export const ADM_ROUTE_MODULE: ITssRouteModule<AdmRouteKey> = {
  key: "adm",
  routes: [
    { key: "staffSkills", path: "/staff-skills", label: "Nhân sự và kỹ năng", icon: "People", description: "Năng lực và phạm vi hỗ trợ.", navigationOrder: 9 },
    { key: "supportOrganization", path: "/support-organization", label: "Tổ chức HTKT", icon: "Org", description: "Đồng bộ nhân sự TTTK và phân bổ tổ chức hỗ trợ.", navigationOrder: 10 },
  ],
};
