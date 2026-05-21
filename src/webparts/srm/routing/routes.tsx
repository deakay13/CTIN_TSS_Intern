export interface IRouteMeta {
  key: string;
  path: string;
  label: string;
  icon: string;
  description?: string;
  comingSoon?: boolean;
  resourceCode?: string;
}

export const SHOW_IMPORT_HUB = false; // Thay đổi thành true khi muốn hiển thị chức năng Import Hub (Import Data)

export const ROUTES: IRouteMeta[] = [
  {
    key: "home",
    path: "/",
    label: "Trang chủ",
    icon: "Home",
    description: "Trang chủ hệ thống SRM",
  },
  {
    key: "categories",
    path: "/categories",
    label: "Danh mục",
    icon: "Tag",
    description: "Quản lý danh mục phân loại dự án.",
    resourceCode: "categories",
  },
  {
    key: "plans",
    path: "/plans",
    label: "Kế hoạch",
    icon: "TaskManager",
    description: "Quản lý kế hoạch cá nhân.",
    resourceCode: "plans",
  },
  {
    key: "projects",
    path: "/projects",
    label: "Tổng hợp Dự án",
    icon: "ProjectCollection",
    description: "Quản lý dự án nội bộ của trung tâm.",
    resourceCode: "projects",
  },
  {
    key: "reports",
    path: "/reports",
    label: "Nhật ký công việc",
    icon: "ReportDocument",
    description: "Ghi nhận nhật ký và xem báo cáo tuần.",
    resourceCode: "reports",
  },
  ...(SHOW_IMPORT_HUB
    ? [
        {
          key: "systemSync",
          path: "/import-hub",
          label: "Import Hub",
          icon: "DatabaseSync",
          description: "Đồng bộ dữ liệu lịch sử từ Excel.",
          resourceCode: "systemSync",
        },
      ]
    : []),
];

export const DEFAULT_ROUTE_PATH = "/";
