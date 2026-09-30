import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { SidebarTooltip } from "@core/ui";
import styles from "./Sidebar.module.scss";

export interface SidebarSubItem {
  id: string;
  title: string;
  path: string;
  icon?: string;
}

export interface SidebarItem {
  id: string;
  title: string;
  icon: string;
  iconFilled: string;
  path: string;
  section?: string;
  resourceCode?: string;
  activePaths?: string[];
  children?: SidebarSubItem[];
}

const sidebarItems: readonly SidebarItem[] = [
  { id: "dashboard", title: "Tổng quan & Báo cáo", icon: "ViewDashboard", iconFilled: "ViewDashboard", path: "/" },
  { id: "intakeRequest", title: "Yêu cầu tiếp nhận", icon: "Inbox", iconFilled: "Inbox", path: "/intake" },
  { id: "tickets", title: "Phiếu hỗ trợ kỹ thuật", icon: "Ticket", iconFilled: "Ticket", path: "/tickets" },
  { id: "rma", title: "RMA", icon: "Repair", iconFilled: "Repair", path: "/assets?section=rma" },
  {
    id: "supportCatalog",
    title: "Danh mục hỗ trợ",
    section: "DANH MỤC & VẬN HÀNH",
    icon: "FolderOpen",
    iconFilled: "FolderOpen",
    path: "/support-categories",
    children: [
      { id: "supportCategories", title: "Khách hàng", icon: "People", path: "/support-categories" },
      { id: "assets", title: "Thiết bị", icon: "Devices3", path: "/assets" },
      { id: "supportProjects", title: "Dự án", icon: "ProjectCollection", path: "/support-projects" },
    ],
  },
  {
    id: "slaPolicies",
    title: "Quản lý SLA",
    section: "DANH MỤC & VẬN HÀNH",
    icon: "Timer",
    iconFilled: "Timer",
    path: "/sla-policies?section=definitions",
    activePaths: ["/sla-policies"],
    children: [
      { id: "slaDefinitions", title: "Chính sách SLA", icon: "Timer", path: "/sla-policies?section=definitions" },
      { id: "slaMappings", title: "Liên kết dự án", icon: "Link", path: "/sla-policies?section=mappings" },
      { id: "slaCalendars", title: "Lịch chính sách", icon: "Calendar", path: "/sla-policies?section=calendars" },
      { id: "slaWarnings", title: "Chính sách cảnh báo", icon: "Warning", path: "/sla-policies?section=warnings" },
      { id: "slaEvents", title: "Sự kiện SLA", icon: "Event", path: "/sla-policies?section=events" },
    ],
  },
  { id: "projectDataImport", title: "Nhập dữ liệu", icon: "Upload", iconFilled: "Upload", path: "/import-project-data", section: "DANH MỤC & VẬN HÀNH" },
  {
    id: "formManagement",
    title: "Biểu mẫu",
    section: "THIẾT LẬP & TIỆN ÍCH",
    icon: "FormLibrary",
    iconFilled: "FormLibrary",
    path: "/admin/form-templates",
    children: [
      { id: "frmTemplates", title: "Biểu mẫu", icon: "FormLibrary", path: "/admin/form-templates" },
      { id: "frmEmailTemplates", title: "Mẫu email", icon: "Mail", path: "/admin/email-templates" },
    ],
  },
  {
    id: "intakeSettings",
    title: "Thiết lập tiếp nhận",
    section: "THIẾT LẬP & TIỆN ÍCH",
    icon: "Settings",
    iconFilled: "Settings",
    path: "/ticket-channels",
    children: [
      { id: "ticketChannels", title: "Kênh tiếp nhận", icon: "ContactInfo", path: "/ticket-channels" },
      { id: "admIntakeEmailExclusions", title: "Quy tắc loại trừ email", icon: "Blocked2", path: "/adm?tab=intake-email-exclusions" },
    ],
  },
  {
    id: "admHub",
    title: "Quản trị hệ thống",
    section: "THIẾT LẬP & TIỆN ÍCH",
    icon: "Shield",
    iconFilled: "Shield",
    path: "/adm?tab=employees",
    children: [
      { id: "admEmployees", title: "Nhân sự TSS", icon: "People", path: "/adm?tab=employees" },
      { id: "admTeams", title: "Nhóm và năng lực", icon: "Group", path: "/adm?tab=teams" },
      { id: "admTaxonomy", title: "Danh mục chuyên môn", icon: "BuildQueue", path: "/adm?tab=taxonomy" },
      { id: "admRbac", title: "Ma trận phân quyền", icon: "Permissions", path: "/adm?tab=rbac" },
      { id: "admDataScope", title: "Phạm vi dữ liệu", icon: "Filter", path: "/adm?tab=datascope" },
      { id: "admRouting", title: "Mô phỏng định tuyến", icon: "BranchMerge", path: "/adm?tab=routing" },
    ],
  },
];

const allSidebarPaths = (items: readonly SidebarItem[]): readonly string[] => items.reduce<string[]>((paths, item) => {
  paths.push(item.path);
  item.children?.forEach((child) => paths.push(child.path));
  return paths;
}, []);

export const isSidebarPathActive = (
  targetPath: string,
  currentPath: string,
  currentSearch: string,
  querySpecificPathIsActive = false,
): boolean => {
  const separatorIndex = targetPath.indexOf("?");
  const targetPathname = separatorIndex >= 0 ? targetPath.slice(0, separatorIndex) : targetPath;
  if (currentPath !== targetPathname && !currentPath.startsWith(`${targetPathname}/`)) return false;

  if (separatorIndex < 0) {
    return !querySpecificPathIsActive;
  }

  if (currentPath !== targetPathname) return false;
  const expected = new URLSearchParams(targetPath.slice(separatorIndex + 1));
  const actual = new URLSearchParams(currentSearch);
  let matches = true;
  expected.forEach((value, key) => {
    if (actual.get(key) !== value) matches = false;
  });
  return matches;
};


export interface SidebarProps {
  open?: boolean;
  onClose?: () => void;
  hiddenItemIds?: string[];
}

const SidebarMenuItem: React.FC<{
  item: SidebarItem;
  isActive: boolean;
  onClick: () => void;
  collapsed: boolean;
  index: number;
}> = ({ item, isActive, onClick, collapsed, index }) => {
  const buttonContent = (
    <button
      type="button"
      aria-label={item.title}
      aria-current={isActive ? "page" : undefined}
      className={`${styles.sidebarButton} ${isActive ? styles.active : ""}`}
      onClick={onClick}
    >
      <Icon
        iconName={isActive ? item.iconFilled : item.icon}
        className={styles.sidebarIcon}
      />
      {!collapsed && <span className={styles.sidebarText}>{item.title}</span>}
    </button>
  );

  const animationStyle = { animationDelay: `${index * 0.05}s` };

  // Only show tooltip when collapsed
  if (collapsed) {
    return (
      <li className={`${styles.sidebarItem} ${styles.animateFadeIn}`} style={animationStyle}>
        <SidebarTooltip content={item.title} position="right">
          {buttonContent}
        </SidebarTooltip>
      </li>
    );
  }

  return <li className={`${styles.sidebarItem} ${styles.animateFadeIn}`} style={animationStyle}>{buttonContent}</li>;
};

// Expandable menu item with children
const SidebarExpandableMenuItem: React.FC<{
  item: SidebarItem;
  isActive: boolean;
  collapsed: boolean;
  collapsedExpanded: boolean;
  onCollapsedToggle: () => void;
  onNavigate: (path: string) => void;
  currentPath: string;
  currentSearch: string;
  querySpecificPathIsActive: boolean;
  index: number;
}> = ({ item, isActive, collapsed, collapsedExpanded, onCollapsedToggle, onNavigate, currentPath, currentSearch, querySpecificPathIsActive, index }) => {
  const [expanded, setExpanded] = React.useState(isActive);

  React.useEffect(() => {
    if (isActive) {
      setExpanded(true);
    }
  }, [isActive]);

  const handleToggle = () => {
    const firstChildPath = item.children?.[0]?.path || item.path;
    if (collapsed) {
      onCollapsedToggle();
      if (!collapsedExpanded) {
        onNavigate(firstChildPath);
      }
      return;
    }

    if (expanded) {
      setExpanded(false);
      return;
    }

    setExpanded(true);
    onNavigate(firstChildPath);
  };

  const isChildActive = (childPath: string) => {
    return isSidebarPathActive(childPath, currentPath, currentSearch, querySpecificPathIsActive);
  };

  const buttonContent = (
    <button
      type="button"
      aria-label={item.title}
      aria-current={isActive ? "page" : undefined}
      aria-expanded={!collapsed ? expanded : undefined}
      className={`${styles.sidebarButton} ${isActive ? styles.active : ""}`}
      onClick={handleToggle}
    >
      <Icon
        iconName={isActive ? item.iconFilled : item.icon}
        className={styles.sidebarIcon}
      />
      {!collapsed && (
        <>
          <span className={styles.sidebarText}>{item.title}</span>
          <Icon
            iconName={expanded ? "ChevronUp" : "ChevronDown"}
            className={styles.expandIcon}
          />
        </>
      )}
    </button>
  );

  const animationStyle = { animationDelay: `${index * 0.05}s` };

  // When collapsed, keep the submenu hidden and show only the category tooltip
  if (collapsed) {
    return (
      <li className={`${styles.sidebarItem} ${styles.animateFadeIn}`} style={animationStyle}>
        <SidebarTooltip content={item.title} position="right">
          {buttonContent}
        </SidebarTooltip>
        {collapsedExpanded && <ul className={styles.collapsedSubmenuIcons} aria-label={`Mục con của ${item.title}`}>
          {item.children?.map((child) => (
            <li key={child.id}>
              <SidebarTooltip content={child.title} position="right">
                <button
                  type="button"
                  aria-label={child.title}
                  className={`${styles.collapsedSubmenuIconButton} ${isChildActive(child.path) ? styles.active : ""}`}
                  onClick={() => onNavigate(child.path)}
                >
                  {child.icon && <Icon iconName={child.icon} className={styles.submenuIcon} />}
                </button>
              </SidebarTooltip>
            </li>
          ))}
        </ul>}
      </li>
    );
  }

  return (
    <li className={`${styles.sidebarItem} ${styles.expandableItem} ${styles.animateFadeIn}`} style={animationStyle}>
      {buttonContent}
      {item.children && (
        <ul
          className={`${styles.submenu} ${expanded ? styles.submenuExpanded : ""}`}
        >
          {item.children.map((child) => (
            <li key={child.id} className={styles.submenuItem}>
              <button
                type="button"
                className={`${styles.submenuButton} ${isChildActive(child.path) ? styles.active : ""
                  }`}
                onClick={() => onNavigate(child.path)}
              >
                {child.icon && <Icon iconName={child.icon} className={styles.submenuIcon} />}
                <span className={styles.submenuText}>{child.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onClose,
  hiddenItemIds = [],
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = React.useState(false);
  const [collapsedExpandedItemId, setCollapsedExpandedItemId] = React.useState<string>();
  const querySpecificPathIsActive = allSidebarPaths(sidebarItems).some((path) =>
    path.indexOf("?") >= 0 && isSidebarPathActive(path, location.pathname, location.search),
  );

  // Filter ra những item không có quyền xem hoặc bị vô hiệu hóa
  const visibleItems = sidebarItems
    .filter((item) => !hiddenItemIds.includes(item.id))
    .map((item) => item.children
      ? { ...item, children: item.children.filter((child) => !hiddenItemIds.includes(child.id)) }
      : item)
    .filter((item) => !item.children || item.children.length > 0);

  const handleItemClick = (item: SidebarItem) => {
    navigate(item.path);
    if (onClose) onClose();
  };

  const handleNavigate = (path: string) => {
    navigate(path);
  };

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (!next) {
        setCollapsedExpandedItemId(undefined);
      }
      return next;
    });
  };

  const isItemActive = (item: SidebarItem): boolean => {
    const currentPath = location.pathname;
    if (item.activePaths?.some((p) => currentPath === p || currentPath.startsWith(p + "/"))) {
      return true;
    }
    if (item.children) {
      return item.children.some(
        (child) => isSidebarPathActive(
          child.path,
          currentPath,
          location.search,
          querySpecificPathIsActive,
        ),
      );
    }
    // For home page, only match exact path "/"
    if (item.path === "/") {
      return currentPath === "/";
    }

    return isSidebarPathActive(item.path, currentPath, location.search, querySpecificPathIsActive);
  };

  return (
    <aside
      className={`${styles.sidebar} ${open ? styles.open : ""} ${collapsed ? styles.collapsed : styles.expanded
        }`}
      aria-label="Thanh điều hướng chính"
    >
      <div className={styles.sidebarHeader}>
        <button
          type="button"
          className={styles.hamburgerButton}
          onClick={toggleCollapse}
          aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          title={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
        >
          <Icon
            iconName="GlobalNavButton"
            className={styles.hamburgerIcon}
          />
        </button>
      </div>

      <nav className={`${styles.sidebarNav} custom-scrollbar`} aria-label="Menu chính">
        <ul className={styles.sidebarList}>
          {visibleItems.map((item, index) => (
            <React.Fragment key={item.id}>
              {!collapsed && item.section && item.section !== visibleItems[index - 1]?.section && (
                <li className={styles.sidebarSectionTitle}>{item.section}</li>
              )}
              {item.children ? (
                <SidebarExpandableMenuItem
                  item={item}
                  isActive={isItemActive(item)}
                  collapsed={collapsed}
                  collapsedExpanded={collapsedExpandedItemId === item.id}
                  onCollapsedToggle={() => setCollapsedExpandedItemId((prev) => prev === item.id ? undefined : item.id)}
                  onNavigate={handleNavigate}
                  currentPath={location.pathname}
                  currentSearch={location.search}
                  querySpecificPathIsActive={querySpecificPathIsActive}
                  index={index}
                />
              ) : (
                <SidebarMenuItem
                  item={item}
                  isActive={isItemActive(item)}
                  onClick={() => handleItemClick(item)}
                  collapsed={collapsed}
                  index={index}
                />
              )}
            </React.Fragment>
          ))}
        </ul>
      </nav>
    </aside>
  );
};
