import * as React from "react";
import { Link, matchPath, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "./Breadcrumbs.module.scss";

export interface IBreadcrumbRouteMeta {
  readonly key: string;
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

export interface IBreadcrumbsProps {
  readonly routes: readonly IBreadcrumbRouteMeta[];
}

interface IBreadcrumbItem {
  readonly key: string;
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

interface IBreadcrumbLocationState {
  readonly breadcrumbLabel?: unknown;
}

interface IChildBreadcrumb {
  readonly grandparentLabel?: string;
  readonly grandparentIcon?: string;
  readonly grandparentPath?: string;
  readonly parentLabel: string;
  readonly parentIcon: string;
  readonly childLabel: string;
  readonly childIcon: string;
  readonly parentPath: string;
}

const getChildBreadcrumb = (pathname: string, search: string): IChildBreadcrumb | undefined => {
  if (pathname === "/support-categories") {
    return { parentLabel: "Danh mục hỗ trợ", parentIcon: "FolderOpen", childLabel: "Khách hàng", childIcon: "People", parentPath: "/support-categories" };
  }
  if (pathname === "/support-projects") {
    return { parentLabel: "Danh mục hỗ trợ", parentIcon: "FolderOpen", childLabel: "Dự án", childIcon: "ProjectCollection", parentPath: "/support-categories" };
  }
  if (pathname === "/assets") {
    const searchParams = new URLSearchParams(search);
    if (searchParams.get("section") === "rma") {
      if (searchParams.has("rmaId")) {
        return { parentLabel: "RMA", parentIcon: "Repair", childLabel: "Chi tiết RMA", childIcon: "Page", parentPath: "/assets?section=rma" };
      }
      return undefined;
    }
    return { parentLabel: "Danh mục hỗ trợ", parentIcon: "FolderOpen", childLabel: "Thiết bị", childIcon: "Devices3", parentPath: "/support-categories" };
  }
  if (pathname === "/sla-policies") {
    const section = new URLSearchParams(search).get("section") || "definitions";
    if (section === "calendarExceptions") {
      return {
        grandparentLabel: "Chính sách SLA",
        grandparentIcon: "Timer",
        grandparentPath: "/sla-policies?section=definitions",
        parentLabel: "Lịch chính sách",
        parentIcon: "Calendar",
        childLabel: "Danh sách ngày nghỉ",
        childIcon: "Calendar",
        parentPath: "/sla-policies?section=calendars",
      };
    }
    const children: Record<string, Pick<IChildBreadcrumb, "childLabel" | "childIcon">> = {
      definitions: { childLabel: "Chính sách SLA", childIcon: "Timer" },
      mappings: { childLabel: "Liên kết dự án", childIcon: "Link" },
      calendars: { childLabel: "Lịch chính sách", childIcon: "Calendar" },
      warnings: { childLabel: "Chính sách cảnh báo", childIcon: "Warning" },
      events: { childLabel: "Sự kiện SLA", childIcon: "Event" },
    };
    const child = children[section] || children.definitions;
    return { parentLabel: "Quản lý SLA", parentIcon: "Timer", ...child, parentPath: "/sla-policies?section=definitions" };
  }
  if (pathname === "/adm") {
    const tab = new URLSearchParams(search).get("tab") || "employees";
    if (tab === "intake-email-exclusions") {
      return undefined;
    }
    const children: Record<string, Pick<IChildBreadcrumb, "childLabel" | "childIcon">> = {
      employees: { childLabel: "Nhân sự TSS", childIcon: "People" },
      teams: { childLabel: "Nhóm hỗ trợ", childIcon: "Group" },
      taxonomy: { childLabel: "Danh mục chuyên môn", childIcon: "BuildQueue" },
      rbac: { childLabel: "Ma trận phân quyền", childIcon: "Permissions" },
      datascope: { childLabel: "Phạm vi dữ liệu", childIcon: "Filter" },
      routing: { childLabel: "Mô phỏng định tuyến", childIcon: "BranchMerge" },
    };
    const child = children[tab] || children.employees;
    return { parentLabel: "Quản trị hệ thống", parentIcon: "Shield", ...child, parentPath: "/adm?tab=employees" };
  }
  if (pathname === "/admin/email-templates") {
    return { parentLabel: "Biểu mẫu", parentIcon: "FormLibrary", childLabel: "Mẫu email", childIcon: "Mail", parentPath: "/admin/form-templates" };
  }
  return undefined;
};

const normalizePath = (path: string): string => {
  if (path === "/") return path;
  return path.replace(/\/+$/, "");
};

const findRouteForPath = (
  path: string,
  routes: readonly IBreadcrumbRouteMeta[],
): IBreadcrumbRouteMeta | undefined => {
  const normalizedPath = normalizePath(path);
  const exactStaticRoute = routes.find(
    (route) => normalizePath(route.path) === normalizedPath,
  );
  if (exactStaticRoute) return exactStaticRoute;

  return routes.find((route) => Boolean(matchPath(
    { path: normalizePath(route.path), end: true },
    normalizedPath,
  )));
};

export const buildBreadcrumbItems = (
  pathname: string,
  routes: readonly IBreadcrumbRouteMeta[],
  finalLabel?: string,
): readonly IBreadcrumbItem[] => {
  const segments = pathname.split("/").filter(Boolean);
  const items: IBreadcrumbItem[] = [];

  segments.forEach((_, index) => {
    const path = `/${segments.slice(0, index + 1).join("/")}`;
    const route = findRouteForPath(path, routes);
    if (!route || items.some((item) => item.key === route.key)) return;

    items.push({
      key: route.key,
      path,
      label: route.label,
      icon: route.icon || "Page",
    });
  });

  if (finalLabel && items.length > 0) {
    const finalIndex = items.length - 1;
    items[finalIndex] = { ...items[finalIndex], label: finalLabel };
  }

  return items;
};

export const Breadcrumbs: React.FC<IBreadcrumbsProps> = ({ routes }) => {
  const location = useLocation();
  const locationState = location.state as IBreadcrumbLocationState | null;
  const breadcrumbLabel = typeof locationState?.breadcrumbLabel === "string"
    ? locationState.breadcrumbLabel.trim()
    : "";
  const searchParams = new URLSearchParams(location.search);
  const isRmaRoute = location.pathname === "/assets" && searchParams.get("section") === "rma";
  const baseItems = buildBreadcrumbItems(
    location.pathname,
    routes,
    isRmaRoute ? "RMA" : breadcrumbLabel || undefined,
  );
  const isStandaloneEmailExclusionsRoute = location.pathname === "/adm"
    && searchParams.get("tab") === "intake-email-exclusions";
  const childBreadcrumb = getChildBreadcrumb(location.pathname, location.search);
  const hasGrandparent = Boolean(
    childBreadcrumb?.grandparentLabel
      && childBreadcrumb.grandparentIcon
      && childBreadcrumb.grandparentPath,
  );
  const items = isStandaloneEmailExclusionsRoute
    ? [{
      key: "intake-email-exclusions",
      path: location.pathname + location.search,
      label: "Quy tắc loại trừ email",
      icon: "Blocked2",
    }]
    : childBreadcrumb && baseItems.length > 0
    ? [
      ...(hasGrandparent ? [{
        ...baseItems[0],
        key: `${baseItems[0].key}:grandparent`,
        path: childBreadcrumb.grandparentPath as string,
        label: childBreadcrumb.grandparentLabel as string,
        icon: childBreadcrumb.grandparentIcon as string,
      }] : []),
      {
        ...baseItems[0],
        key: hasGrandparent ? `${baseItems[0].key}:parent` : baseItems[0].key,
        path: childBreadcrumb.parentPath,
        label: childBreadcrumb.parentLabel,
        icon: childBreadcrumb.parentIcon,
      },
      { key: `${baseItems[0].key}:child`, path: location.pathname + location.search, label: childBreadcrumb.childLabel, icon: childBreadcrumb.childIcon },
    ]
    : baseItems;

  if (location.pathname === "/") {
    return null;
  }

  return (
    <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
      <ol>
        <li className={styles.breadcrumbItem}>
          <Link to="/" className={styles.breadcrumbLink}>
            <Icon iconName="Home" className={styles.icon} />
            <span>Trang chủ</span>
          </Link>
        </li>

        {items.map((item, index) => {
          const isLast = index === items.length - 1;

          return (
            <li key={`${item.key}:${item.path}`} className={styles.breadcrumbItem}>
              <Icon iconName="ChevronRight" className={styles.separator} />
              {isLast ? (
                <span className={styles.breadcrumbCurrent} aria-current="page">
                  <Icon iconName={item.icon} className={styles.icon} />
                  <span>{item.label}</span>
                </span>
              ) : (
                <Link to={item.path} className={styles.breadcrumbLink}>
                  <Icon iconName={item.icon} className={styles.icon} />
                  <span>{item.label}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
