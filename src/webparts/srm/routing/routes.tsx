export interface IRouteMeta {
  key: string;
  path: string;
  label: string;
  icon: string;
  description?: string;
  comingSoon?: boolean;
  resourceCode?: string;
}

export const ROUTES: IRouteMeta[] = [
  {
    key: "home",
    path: "/",
    label: "Trang chủ",
    icon: "Home",
    description: "Trang chủ hệ thống SRM",
  },
  {
    key: "assign-project-code",
    path: "/assign-project-code",
    label: "Cấp mã dự án",
    icon: "ProjectDocument",
    description: "Quản lý và Cấp mã dự án theo năm.",
    resourceCode: "assign-project-code",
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
    key: "projects",
    path: "/projects",
    label: "Dự án",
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
];

export const DEFAULT_ROUTE_PATH = "/";
