import * as React from "react";

import styles from "../../styles/FrmManagementLayout.module.scss";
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
  children,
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
