import type { ITssRouteModule } from "../types";

export type PlatformRouteKey =
  | "dashboard"
  | "tickets"
  | "ticketDetail"
  | "ticketIntake"
  | "onCall";

export const PLATFORM_ROUTE_MODULE: ITssRouteModule<PlatformRouteKey> = {
  key: "platform",
  routes: [
    { key: "dashboard", path: "/", label: "Điều hành", icon: "ViewDashboard", description: "Tổng quan vận hành HTKT.", navigationOrder: 0 },
    { key: "tickets", path: "/tickets", label: "Yêu cầu hỗ trợ", icon: "IncidentTriangle", description: "Tiếp nhận và xử lý ticket.", navigationOrder: 1 },
    { key: "ticketDetail", path: "/tickets/:ticketId", label: "Chi tiết yêu cầu", icon: "IncidentTriangle", description: "Chi tiết và lịch sử xử lý ticket.", navigationOrder: 2, showInNavigation: false },
    { key: "ticketIntake", path: "/tickets/new", label: "Tạo yêu cầu", icon: "Add", description: "Ghi nhận yêu cầu hỗ trợ mới.", navigationOrder: 3 },
    { key: "onCall", path: "/on-call", label: "Trực vận hành", icon: "DateTime", description: "Phân công trực và dự phòng.", navigationOrder: 4 },
  ],
};
