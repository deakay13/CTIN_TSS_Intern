import type { ITssRouteModule } from "../types";

/**
 * Owner: feature/mdm-master-data.
 * AI scope: register MDM routes here; do not edit another module route file.
 */
export type MdmRouteKey =
  | "supportProjects"
  | "assets"
  | "supportCategories"
  | "ticketChannels"
  | "projectDataImport";

export const MDM_ROUTE_MODULE: ITssRouteModule<MdmRouteKey> = {
  key: "mdm",
  routes: [
    { key: "supportProjects", path: "/support-projects", label: "Dự án hỗ trợ", icon: "ProjectCollection", description: "Phạm vi dịch vụ khách hàng.", navigationOrder: 5 },
    { key: "assets", path: "/assets", label: "Thiết bị", icon: "Devices3", description: "Thiết bị, serial và RMA.", navigationOrder: 6 },
    { key: "supportCategories", path: "/support-categories", label: "Khách hàng", icon: "People", description: "Phân loại dịch vụ và yêu cầu hỗ trợ.", navigationOrder: 4 },
    { key: "ticketChannels", path: "/ticket-channels", label: "Kênh tiếp nhận", icon: "ContactInfo", description: "Danh mục kênh tiếp nhận phiếu yêu cầu.", navigationOrder: 7 },
    { key: "projectDataImport", path: "/import-project-data", label: "Nhập dữ liệu", icon: "Upload", description: "Import CSV Khách hàng/Thiết bị/Dự án.", navigationOrder: 8 },
  ],
};
