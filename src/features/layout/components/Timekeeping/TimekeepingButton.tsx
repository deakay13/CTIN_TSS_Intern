import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "../HeaderNav/HeaderNav.module.scss";

interface TimekeepingButtonProps {
  variant: "desktop" | "mobile";
}

export const TimekeepingButton: React.FC<TimekeepingButtonProps> = ({
  variant,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isActive = location.pathname === "/timekeeping";

  if (variant === "mobile") {
    return (
      <button
        type="button"
        className={`${styles.mobileNavItem} ${isActive ? styles.active : ""}`}
        onClick={() => navigate("/timekeeping")}
      >
        <Icon iconName="Calendar" className={styles.mobileNavIcon} />
        <span className={styles.mobileNavLinkText}>Bảng chấm công</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`${styles.navButton} ${isActive ? styles.active : ""}`}
      onClick={() => navigate("/timekeeping")}
    >
      <Icon iconName="Calendar" className={styles.navIcon} />
      <span>Bảng chấm công</span>
    </button>
  );
};
