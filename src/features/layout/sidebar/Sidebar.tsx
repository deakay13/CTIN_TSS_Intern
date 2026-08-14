import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { SidebarTooltip } from "@core/ui";
import styles from "./Sidebar.module.scss";
import { getNavigableRoutes } from "@webparts/tss/routing/routes";

export interface SidebarSubItem {
  id: string;
  title: string;
  path: string;
}

export interface SidebarItem {
  id: string;
  title: string;
  icon: string;
  iconFilled: string;
  path: string;
  resourceCode?: string;
  activePaths?: string[];
  children?: SidebarSubItem[];
}

const sidebarItems: readonly SidebarItem[] = getNavigableRoutes().map((route) => ({
  id: route.key,
  title: route.label,
  icon: route.icon,
  iconFilled: route.icon,
  path: route.path,
  activePaths: route.activePaths,
}));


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
  onNavigate: (path: string) => void;
  currentPath: string;
  index: number;
}> = ({ item, isActive, collapsed, onNavigate, currentPath, index }) => {
  const [expanded, setExpanded] = React.useState(isActive);

  React.useEffect(() => {
    if (isActive) {
      setExpanded(true);
    }
  }, [isActive]);

  const handleToggle = () => {
    if (collapsed) {
      // When collapsed, clicking directly navigates to main path
      onNavigate(item.path);
    } else {
      setExpanded((prev) => !prev);
    }
  };

  const isChildActive = (childPath: string) => {
    // Exact match first
    if (currentPath === childPath) return true;

    // For paths like /leave, only match exact (not /leave/tracking)
    // For paths like /leave/tracking, also match sub-paths like /leave/tracking/xxx
    if (childPath !== item.path && currentPath.startsWith(childPath + "/")) {
      return true;
    }

    // For the base path (e.g., /leave), only be active if current path is exactly that
    // and not any of the other children paths
    if (childPath === item.path) {
      const otherChildPaths =
        item.children?.filter((c) => c.path !== childPath).map((c) => c.path) ||
        [];
      const isOnOtherChild = otherChildPaths.some(
        (p) => currentPath === p || currentPath.startsWith(p + "/"),
      );
      return (
        !isOnOtherChild &&
        (currentPath === childPath || currentPath.startsWith(childPath + "/"))
      );
    }

    return false;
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

  // When collapsed, show tooltip with submenu options
  if (collapsed) {
    const tooltipContent = (
      <div className={styles.submenuTooltip}>
        <div className={styles.submenuTooltipTitle}>{item.title}</div>
        {item.children?.map((child) => (
          <button type="button"
            key={child.id}
            className={`${styles.submenuTooltipItem} ${isChildActive(child.path) ? styles.active : ""
              }`}
            onClick={() => onNavigate(child.path)}
          >
            {child.title}
          </button>
        ))}
      </div>
    );

    return (
      <li className={`${styles.sidebarItem} ${styles.animateFadeIn}`} style={animationStyle}>
        <SidebarTooltip content={tooltipContent} position="right">
          {buttonContent}
        </SidebarTooltip>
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

  // Filter ra những item không có quyền xem hoặc bị vô hiệu hóa
  const visibleItems = sidebarItems.filter(
    (item) =>
      !hiddenItemIds.includes(item.id),
  );

  const handleItemClick = (item: SidebarItem) => {
    navigate(item.path);
    if (onClose) onClose();
  };

  const handleNavigate = (path: string) => {
    navigate(path);
    if (onClose) onClose();
  };

  const toggleCollapse = () => {
    setCollapsed((prev) => !prev);
  };

  const isItemActive = (item: SidebarItem): boolean => {
    const currentPath = location.pathname;
    if (item.children) {
      return item.children.some(
        (child) =>
          currentPath === child.path ||
          currentPath.startsWith(child.path + "/"),
      );
    }
    // For home page, only match exact path "/"
    if (item.path === "/") {
      return currentPath === "/";
    }

    if (item.activePaths?.some((p) => currentPath === p || currentPath.startsWith(p + "/"))) {
      return true;
    }

    // For other items, match exact or starts with
    return currentPath === item.path || currentPath.startsWith(item.path + "/");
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
        {!collapsed && <h3 className={styles.sidebarTitle}>TSS</h3>}
      </div>

      <nav className={styles.sidebarNav} aria-label="Menu chính">
        <ul className={styles.sidebarList}>
          {visibleItems.map((item, index) =>
            item.children ? (
              <SidebarExpandableMenuItem
                key={item.id}
                item={item}
                isActive={isItemActive(item)}
                collapsed={collapsed}
                onNavigate={handleNavigate}
                currentPath={location.pathname}
                index={index}
              />
            ) : (
              <SidebarMenuItem
                key={item.id}
                item={item}
                isActive={isItemActive(item)}
                onClick={() => handleItemClick(item)}
                collapsed={collapsed}
                index={index}
              />
            ),
          )}
        </ul>
      </nav>
    </aside>
  );
};
