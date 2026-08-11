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
  const items = buildBreadcrumbItems(location.pathname, routes, breadcrumbLabel || undefined);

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
