import * as React from "react";

import styles from "./FrmManagementLayout.module.scss";
import { FRM_COMPACT_CONTAINER_MAX_WIDTH } from "../responsiveContract";

export type FrmManagementArea =
  | "templates"
  | "designer"
  | "email"
  | "preview";

export interface IFrmManagementLayoutProps {
  activeArea?: FrmManagementArea;
  children: React.ReactNode;
  onTemplates?(): void;
  onEmailTemplates?(): void;
}

export const FrmManagementLayout: React.FC<IFrmManagementLayoutProps> = ({
  activeArea,
  children,
  onTemplates,
  onEmailTemplates,
}) => {
  const [isCompactContainer, setIsCompactContainer] = React.useState(false);
  const shellRef = React.useRef<HTMLElement | null>(null);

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
        {(onTemplates || onEmailTemplates) && (
          <nav className={styles.topNavTabs} aria-label="Khu vực quản lý biểu mẫu">
            <div className={styles.topNavTabsList}>
              {onTemplates && (
                <button
                  type="button"
                  className={`${styles.tabButton} ${activeArea === "templates" ? styles.tabButtonActive : ""}`}
                  disabled={activeArea === "templates"}
                  aria-current={activeArea === "templates" ? "page" : undefined}
                  onClick={onTemplates}
                >
                  Biểu mẫu
                </button>
              )}
              {onEmailTemplates && (
                <button
                  type="button"
                  className={`${styles.tabButton} ${activeArea === "email" ? styles.tabButtonActive : ""}`}
                  disabled={activeArea === "email"}
                  aria-current={activeArea === "email" ? "page" : undefined}
                  onClick={onEmailTemplates}
                >
                  Mẫu email
                </button>
              )}
            </div>
          </nav>
        )}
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
