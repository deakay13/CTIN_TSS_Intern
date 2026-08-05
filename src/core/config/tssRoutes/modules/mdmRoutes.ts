import type { ITssRouteModule } from "../types";

/**
 * Owner: feature/mdm-master-data.
 * AI scope: register MDM routes here; do not edit another module route file.
 */
export type MdmRouteKey =
  | "supportProjects"
  | "assets"
  | "supportCategories"
  | "importReconciliation";

export const MDM_ROUTE_MODULE: ITssRouteModule<MdmRouteKey> = {
  key: "mdm",
  routes: [
    { key: "supportProjects", path: "/support-projects", label: "Hợp đồng hỗ trợ", icon: "BusinessCenterLogo", description: "Phạm vi dịch vụ khách hàng.", navigationOrder: 5 },
    { key: "assets", path: "/assets", label: "Tài sản", icon: "Processing", description: "Thiết bị, serial và RMA.", navigationOrder: 6 },
    { key: "supportCategories", path: "/support-categories", label: "Danh Mục Khách hàng", icon: "BulletedList", description: "Phân loại dịch vụ và yêu cầu hỗ trợ.", navigationOrder: 7 },
    { key: "importReconciliation", path: "/import-reconciliation", label: "Nhập và đối soát", icon: "BulkUpload", description: "Nhập master data có kiểm soát.", navigationOrder: 11, showInNavigation: false },
  ],
};
