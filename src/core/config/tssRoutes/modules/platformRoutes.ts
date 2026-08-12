import type { ITssRouteModule } from "../types";

export type PlatformRouteKey =
  | "dashboard"
  | "intakeRequest"
  | "tickets"
  | "ticketDetail"
  | "ticketIntake"
  | "onCall";

export const PLATFORM_ROUTE_MODULE: ITssRouteModule<PlatformRouteKey> = {
  key: "platform",
  routes: [
    { key: "dashboard", path: "/", label: "Tổng quan & Báo cáo", icon: "ViewDashboard", description: "Tổng quan vận hành HTKT.", navigationOrder: 1 },
    { key: "intakeRequest", path: "/intake", label: "Yêu cầu tiếp nhận", icon: "Inbox", description: "Quản lý tiếp nhận yêu cầu từ các kênh viễn thông.", navigationOrder: 2 },
    { key: "tickets", path: "/tickets", label: "Phiếu hỗ trợ kỹ thuật", icon: "Ticket", description: "Tiếp nhận và xử lý ticket.", navigationOrder: 3 },
    { key: "ticketDetail", path: "/tickets/:ticketId", label: "Chi tiết yêu cầu", icon: "IncidentTriangle", description: "Chi tiết và lịch sử xử lý ticket.", navigationOrder: 3, showInNavigation: false },
    { key: "ticketIntake", path: "/tickets/new", label: "Tạo yêu cầu", icon: "Add", description: "Ghi nhận yêu cầu hỗ trợ mới.", navigationOrder: 4 },
    { key: "onCall", path: "/on-call", label: "Trực vận hành", icon: "DateTime", description: "Phân công trực và dự phòng.", navigationOrder: 5, showInNavigation: false },
  ],
};
