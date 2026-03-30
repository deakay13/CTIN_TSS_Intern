import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IRouteMeta } from "@webparts/srm/routing/routes";
import styles from "./Header.module.scss";
import { TimekeepingButton, ApprovalDropdown } from "../components";

const SHOW_HEADER_NAV = false;

interface HeaderProps {
  route: IRouteMeta;
  onMenuClick: () => void;
  onSearchClick?: () => void;
  hidden?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  route,
  onMenuClick,
  onSearchClick,
  hidden,
}) => {
  const [isMobile, setIsMobile] = React.useState(
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (!isMobile && !SHOW_HEADER_NAV && !onSearchClick) {
    return null;
  }

  return (
    <>
      <header
        className={`${styles.featureHeader} ${hidden ? styles.headerHidden : ""}`}
      >
        {isMobile ? (
          <div className={styles.mobileNavContainer}>
            <button
              type="button"
              className={styles.sidebarToggleButton}
              onClick={onMenuClick}
            >
              <Icon iconName="GlobalNavButton" />
            </button>

            {SHOW_HEADER_NAV && (
              <div className={styles.mobileNavScrollable}>
                <TimekeepingButton variant="mobile" />
                <ApprovalDropdown variant="mobile" />
              </div>
            )}
          </div>
        ) : (
          <>
            {SHOW_HEADER_NAV && (
              <>
                <TimekeepingButton variant="desktop" />
                <ApprovalDropdown variant="desktop" />
              </>
            )}

            {onSearchClick && (
              <button
                type="button"
                className={styles.searchButton}
                onClick={onSearchClick}
                title="Tìm kiếm (Ctrl+K)"
              >
                <Icon iconName="Search" className={styles.navIcon} />
              </button>
            )}
          </>
        )}
      </header>
    </>
  );
};
