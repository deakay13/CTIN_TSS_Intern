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
}

interface IManagementItem {
  key: "templates" | "email";
  label: string;
  onClick(): void;
}

const FrmManagementTopNav: React.FC<{
  activeArea: FrmManagementArea;
  items: readonly IManagementItem[];
}> = ({ activeArea, items }) => (
  <nav className={styles.topNavTabs} aria-label="Quản lý biểu mẫu động">
    <div className={styles.topNavTabsList}>
      {items.map((item) => {
        const isActive = item.key === activeArea;
        return (
          <button
            key={item.key}
            type="button"
            aria-current={isActive ? "page" : undefined}
            className={`${styles.tabButton} ${isActive ? styles.tabButtonActive : ""}`}
            onClick={item.onClick}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  </nav>
);

export const FrmManagementLayout: React.FC<IFrmManagementLayoutProps> = ({
  activeArea,
  children,
  onTemplates,
  onEmailTemplates,
}) => {
  const [isCompactContainer, setIsCompactContainer] = React.useState(false);
  const shellRef = React.useRef<HTMLElement | null>(null);

  const items: readonly IManagementItem[] = [
    { key: "templates", label: "Biểu mẫu", onClick: onTemplates },
    { key: "email", label: "Mẫu email", onClick: onEmailTemplates },
  ];
  const activeManagementArea = activeArea === "email" ? "email" : "templates";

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
      <div className={styles.managementLayoutContainer}>
        <FrmManagementTopNav activeArea={activeManagementArea} items={items} />

        <div className={styles.contentFullWidth}>
          <div
            id="frm-active-management-content"
            className={styles.activeManagementContent}
          >
            {children}
          </div>
        </div>
      </div>
    </section>
  );
};
