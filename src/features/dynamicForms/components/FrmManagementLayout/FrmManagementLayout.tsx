import * as React from "react";

import styles from "./FrmManagementLayout.module.scss";
import { FRM_COMPACT_CONTAINER_MAX_WIDTH } from "../responsiveContract";

export type FrmManagementArea =
  | "templates"
  | "designer"
  | "email"
  | "preview";

export interface IFrmManagementLayoutProps {
  activeArea: FrmManagementArea;
  children: React.ReactNode;
  onTemplates(): void;
  onEmailTemplates(): void;
  onDesigner?: () => void;
  onPreview?: () => void;
}

interface IManagementItem {
  key: FrmManagementArea | "variables";
  label: string;
  onClick?: () => void;
}

const getAreaLabel = (area: FrmManagementArea): string => {
  switch (area) {
    case "designer":
      return "Thiết kế trường";
    case "email":
      return "Mẫu email";
    case "preview":
      return "Xem trước";
    default:
      return "Mẫu biểu mẫu";
  }
};

const FrmManagementTopNav: React.FC<{
  activeArea: FrmManagementArea;
  items: readonly IManagementItem[];
}> = ({ activeArea, items }) => (
  <nav className={styles.topNavTabs} aria-label="Quản lý biểu mẫu động">
    <div className={styles.topNavTabsList} role="tablist">
      {items.map((item) => {
        const isActive = item.key === activeArea;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`${styles.tabButton} ${isActive ? styles.tabButtonActive : ""}`}
            disabled={!item.onClick && !isActive}
            onClick={item.onClick}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  </nav>
);

const FrmMobileNavigation: React.FC<{
  activeArea: FrmManagementArea;
  items: readonly IManagementItem[];
}> = ({ activeArea, items }) => (
  <nav className={styles.mobileNavigation} aria-label="Khu vực quản lý biểu mẫu">
    {items
      .filter((item) => item.key !== activeArea)
      .map((item) => item.onClick ? (
        <details className={styles.mobileNavigationGroup} key={item.key}>
          <summary>{item.label}</summary>
          <button type="button" onClick={item.onClick}>
            Mở {item.label.toLocaleLowerCase("vi")}
          </button>
        </details>
      ) : (
        <div
          className={styles.mobileNavigationUnavailable}
          key={item.key}
          aria-disabled="true"
        >
          <span>{item.label}</span>
          <span aria-hidden="true">⌄</span>
        </div>
      ))}
  </nav>
);

export const FrmManagementLayout: React.FC<IFrmManagementLayoutProps> = ({
  activeArea,
  children,
  onTemplates,
  onEmailTemplates,
  onDesigner,
  onPreview,
}) => {
  const [isActiveExpanded, setIsActiveExpanded] = React.useState(true);
  const [isCompactContainer, setIsCompactContainer] = React.useState(false);
  const shellRef = React.useRef<HTMLElement | null>(null);

  const items: readonly IManagementItem[] = [
    { key: "templates", label: "Mẫu biểu mẫu", onClick: onTemplates },
    { key: "designer", label: "Thiết kế trường", onClick: onDesigner },
    { key: "email", label: "Mẫu email", onClick: onEmailTemplates },
    { key: "variables", label: "Biến email" },
    { key: "preview", label: "Xem trước", onClick: onPreview },
  ];

  React.useEffect(() => {
    const element = shellRef.current;
    if (!element) {
      return undefined;
    }

    const updateCompactState = (): void => {
      setIsCompactContainer(
        element.getBoundingClientRect().width <= FRM_COMPACT_CONTAINER_MAX_WIDTH,
      );
    };

    updateCompactState();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateCompactState);
      observer.observe(element);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateCompactState);
    return () => window.removeEventListener("resize", updateCompactState);
  }, []);

  return (
    <section
      ref={shellRef}
      className={`${styles.shell} ${
        isCompactContainer ? styles.compactShell : ""
      }`}
    >
      <nav className={styles.breadcrumb} aria-label="Đường dẫn">
        <span>TSS</span>
        <span aria-hidden="true">›</span>
        <span>Quản trị</span>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{getAreaLabel(activeArea)}</span>
      </nav>

      <div className={styles.managementLayoutContainer}>
        <FrmManagementTopNav activeArea={activeArea} items={items} />

        <div className={styles.contentFullWidth}>
          <button
            type="button"
            className={styles.mobileSectionTitle}
            aria-controls="frm-active-management-content"
            aria-expanded={isActiveExpanded}
            onClick={() => setIsActiveExpanded((current) => !current)}
          >
            <span>{getAreaLabel(activeArea)}</span>
            <span aria-hidden="true">{isActiveExpanded ? "⌃" : "⌄"}</span>
          </button>

          <div
            id="frm-active-management-content"
            className={`${styles.activeManagementContent} ${
              isActiveExpanded ? "" : styles.mobileContentCollapsed
            }`}
          >
            {children}
          </div>

          <FrmMobileNavigation activeArea={activeArea} items={items} />
        </div>
      </div>
    </section>
  );
};
