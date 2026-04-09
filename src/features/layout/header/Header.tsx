import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IRouteMeta } from "@webparts/srm/routing/routes";
import { useIsMobile } from "@core/hooks";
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
  const isMobile = useIsMobile();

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
