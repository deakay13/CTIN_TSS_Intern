import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "../HeaderNav/HeaderNav.module.scss";

interface ApprovalItem {
  id: string;
  title: string;
  path: string;
  icon: string;
}

const approvalItems: ApprovalItem[] = [
  {
    id: "leave-request",
    title: "Phê duyệt đơn xin nghỉ phép",
    path: "/leaveRequest",
    icon: "CalendarAgenda",
  },
  {
    id: "attendance-tracking",
    title: "Phê duyệt giải trình chấm công",
    path: "/attendance-tracking",
    icon: "Clock",
  },
  {
    id: "timekeeping-approval",
    title: "Phê duyệt bảng chấm công tổng hợp",
    path: "/timekeeping-approval",
    icon: "Completed",
  },
];

interface ApprovalDropdownProps {
  variant: "desktop" | "mobile";
}

export const ApprovalDropdown: React.FC<ApprovalDropdownProps> = ({
  variant,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [showDropdown, setShowDropdown] = React.useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isItemActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + "/");

  const isAnyActive = approvalItems.some((item) => isItemActive(item.path));

  const handleNavigate = (path: string) => {
    navigate(path);
    setShowDropdown(false);
  };

  if (variant === "mobile") {
    return (
      <>
        {approvalItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${styles.mobileNavItem} ${isItemActive(item.path) ? styles.active : ""}`}
            onClick={() => navigate(item.path)}
          >
            <Icon iconName={item.icon} className={styles.mobileNavIcon} />
            <span className={styles.mobileNavLinkText}>{item.title}</span>
          </button>
        ))}
      </>
    );
  }

  return (
    <div className={styles.approvalDropdownContainer} ref={dropdownRef}>
      <button
        type="button"
        className={`${styles.navButton} ${isAnyActive ? styles.active : ""}`}
        onClick={() => setShowDropdown((prev) => !prev)}
      >
        <Icon iconName="CalendarAgenda" className={styles.navIcon} />
        <span>Phê duyệt</span>
        <Icon
          iconName={showDropdown ? "ChevronUp" : "ChevronDown"}
          className={styles.dropdownIcon}
        />
      </button>

      {showDropdown && (
        <div className={styles.approvalDropdown}>
          {approvalItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.dropdownItem} ${isItemActive(item.path) ? styles.active : ""}`}
              onClick={() => handleNavigate(item.path)}
            >
              <Icon iconName={item.icon} className={styles.dropdownItemIcon} />
              <span>{item.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
