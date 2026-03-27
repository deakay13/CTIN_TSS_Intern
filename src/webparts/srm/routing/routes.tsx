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
];

export const DEFAULT_ROUTE_PATH = "/";
