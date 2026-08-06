import * as React from "react";
import { Link, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "./Breadcrumbs.module.scss";

const pageIcons: { [key: string]: string } = {
  "Trang chủ": "Home",
  adm: "Shield",
  dashboard: "DataBarVertical",
  detail: "Document",
  list: "List",
  preview: "View",
  create: "Add",
  edit: "Edit",
  bulk: "BulkUpload",
  attachments: "Attach",
  "assign-project-code": "ProjectDocument",
  projects: "ProjectDocument",
  reports: "ReportDocument",
  categories: "Tag",
  weekly: "CalendarWorkWeek",
  export: "ExcelDocument",
  plans: "TaskManager",
  "sla-policies": "Timer",
};

const displayNameMap: Record<string, string> = {
  adm: "Quản trị hệ thống",
  create: "Tạo mới",
  edit: "Chỉnh sửa",
  attachments: "Tệp đính kèm",
  preview: "Xem trước",
  "assign-project-code": "Cấp mã dự án",
  projects: "Tổng hợp Dự án",
  reports: "Báo cáo",
  categories: "Danh mục",
  weekly: "Báo cáo tuần",
  export: "Xuất báo cáo",
  plans: "Kế hoạch",
  "sla-policies": "Chính sách SLA",
  tickets: "Phiếu yêu cầu",
  new: "Tạo phiếu yêu cầu",
};

const getPageIcon = (pageName: string): string => {
  if (pageIcons[pageName]) {
    return pageIcons[pageName];
  }
  const lowerPageName = pageName.toLowerCase();
  const matchedKey = Object.keys(pageIcons).find(
    (key) =>
      lowerPageName.includes(key.toLowerCase()) ||
      key.toLowerCase().includes(lowerPageName),
  );
  return matchedKey ? pageIcons[matchedKey] : "Page";
};

const isNumericId = (value: string): boolean => {
  return /^\d+$/.test(value);
};

const isIdLikeSegment = (value: string): boolean => {
  // Numeric IDs or UUID-like strings
  return /^\d+$/.test(value) || /^[0-9a-f-]{8,}$/i.test(value);
};

export const Breadcrumbs: React.FC = () => {
  const location = useLocation();
  const breadcrumbLabel = (location.state as any)?.breadcrumbLabel as
    | string
    | undefined;
  const pathnames = location.pathname.split("/").filter((x) => x);

  // Keep ID segments but they will be replaced by breadcrumbLabel
  const filteredPathnames = pathnames.filter((value) => !isNumericId(value));

  // Check if last segment is an ID-like value → we want to append breadcrumbLabel
  const lastSegment = pathnames[pathnames.length - 1];
  const lastIsId = lastSegment ? isIdLikeSegment(lastSegment) : false;

  // Don't show breadcrumbs on home page
  if (pathnames.length === 0) {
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

        {filteredPathnames.map((value, index) => {
          const originalIndex = pathnames.indexOf(value);
          const to = "/" + pathnames.slice(0, originalIndex + 1).join("/");
          const iconName = getPageIcon(value);
          // If last segment is an ID, none of the filteredPathnames is "last" visually
          const isLast = !lastIsId && index === filteredPathnames.length - 1;
          const displayName = displayNameMap[value] || value;

          return (
            <li key={to} className={styles.breadcrumbItem}>
              <Icon iconName="ChevronRight" className={styles.separator} />
              {isLast ? (
                <span className={styles.breadcrumbCurrent} aria-current="page">
                  <Icon iconName={iconName} className={styles.icon} />
                  <span>{displayName}</span>
                </span>
              ) : (
                <Link to={to} className={styles.breadcrumbLink}>
                  <Icon iconName={iconName} className={styles.icon} />
                  <span>{displayName}</span>
                </Link>
              )}
            </li>
          );
        })}

        {/* If the last URL segment is an ID, render breadcrumbLabel as the final crumb */}
        {lastIsId && (
          <li className={styles.breadcrumbItem}>
            <Icon iconName="ChevronRight" className={styles.separator} />
            <span className={styles.breadcrumbCurrent} aria-current="page">
              <Icon
                iconName={getPageIcon(filteredPathnames[0] || "detail")}
                className={styles.icon}
              />
              <span>{breadcrumbLabel || "Chi tiết"}</span>
            </span>
          </li>
        )}
      </ol>
    </nav>
  );
};
