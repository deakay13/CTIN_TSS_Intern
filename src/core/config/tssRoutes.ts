export type TssRouteKey =
  | "dashboard"
  | "tickets"
  | "ticketDetail"
  | "ticketIntake"
  | "onCall"
  | "supportProjects"
  | "assets"
  | "supportCategories"
  | "slaPolicies"
  | "staffSkills"
  | "supportOrganization"
  | "importReconciliation";

export interface ITssRouteMeta {
  key: TssRouteKey;
  path: string;
  label: string;
  icon: string;
  description: string;
  showInNavigation?: boolean;
}

export const TSS_ROUTES: readonly ITssRouteMeta[] = [
  { key: "dashboard", path: "/", label: "Điều hành", icon: "ViewDashboard", description: "Tổng quan vận hành HTKT." },
  { key: "tickets", path: "/tickets", label: "Yêu cầu hỗ trợ", icon: "IncidentTriangle", description: "Tiếp nhận và xử lý ticket." },
  { key: "ticketDetail", path: "/tickets/:ticketId", label: "Chi tiết yêu cầu", icon: "IncidentTriangle", description: "Chi tiết và lịch sử xử lý ticket.", showInNavigation: false },
  { key: "ticketIntake", path: "/tickets/new", label: "Tạo yêu cầu", icon: "Add", description: "Ghi nhận yêu cầu hỗ trợ mới." },
  { key: "onCall", path: "/on-call", label: "Trực vận hành", icon: "DateTime", description: "Phân công trực và dự phòng." },
  { key: "supportProjects", path: "/support-projects", label: "Hợp đồng hỗ trợ", icon: "BusinessCenterLogo", description: "Phạm vi dịch vụ khách hàng." },
  { key: "assets", path: "/assets", label: "Tài sản", icon: "Processing", description: "Thiết bị, serial và RMA." },
  { key: "supportCategories", path: "/support-categories", label: "Danh mục hỗ trợ", icon: "BulletedList", description: "Phân loại dịch vụ và yêu cầu hỗ trợ." },
  { key: "slaPolicies", path: "/sla-policies", label: "Chính sách SLA", icon: "Timer", description: "Mục tiêu và lịch phục vụ." },
  { key: "staffSkills", path: "/staff-skills", label: "Nhân sự và kỹ năng", icon: "People", description: "Năng lực và phạm vi hỗ trợ." },
  { key: "supportOrganization", path: "/support-organization", label: "Tổ chức HTKT", icon: "Org", description: "Đồng bộ nhân sự TTTK và phân bổ tổ chức hỗ trợ." },
  { key: "importReconciliation", path: "/import-reconciliation", label: "Nhập và đối soát", icon: "BulkUpload", description: "Nhập master data có kiểm soát." },
];

export const DEFAULT_TSS_ROUTE_PATH = "/";

export const getNavigableTssRoutes = (): readonly ITssRouteMeta[] =>
  TSS_ROUTES.filter((route) => route.showInNavigation !== false);
