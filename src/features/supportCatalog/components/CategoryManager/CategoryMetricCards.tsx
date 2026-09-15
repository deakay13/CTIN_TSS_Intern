import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Shimmer } from "@fluentui/react/lib/Shimmer";
import styles from "../../styles/CatalogMetricCards.module.scss";

export interface ICategoryMetricCardsProps {
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  isCursorPaging?: boolean;
  isLoading?: boolean;
  activeStatus?: string;
  onStatusClick?: (status: string) => void;
}

export const CategoryMetricCards: React.FC<ICategoryMetricCardsProps> = ({ 
  totalCount,
  activeCount,
  inactiveCount,
  isCursorPaging: _isCursorPaging,
  isLoading,
  activeStatus,
  onStatusClick,
}) => {
  const isClickable = typeof onStatusClick === "function";

  const getCardClass = (statusKey?: string) => {
    let base = styles.statCard;
    if (isClickable) {
      base += ` ${styles.clickableCard}`;
      if (statusKey && activeStatus === statusKey) {
        base += ` ${styles.activeCard}`;
      }
    }
    return base;
  };

  return (
    <div className={styles.statsGrid3}>
      {/* TỔNG SỐ KHÁCH HÀNG */}
      <div
        className={`${getCardClass()} ${styles.accentBlue}`}
        onClick={isClickable ? () => onStatusClick?.("all") : undefined}
        role={isClickable ? "button" : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onKeyDown={isClickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStatusClick?.("all"); } } : undefined}
        title="Tổng số khách hàng"
      >
        <div className={styles.cardHeader}>
          <Icon iconName="People" className={`${styles.cardIcon} ${styles.iconBlue}`} />
          <span className={styles.cardLabel} title="Tổng số khách hàng">
            <span className={styles.labelFull}>Tổng số khách hàng</span>
            <span className={styles.labelShort}>Tổng khách hàng</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {isLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{totalCount}</span>
          )}
        </div>
      </div>

      {/* KHÁCH HÀNG ĐANG HOẠT ĐỘNG */}
      <div
        className={`${getCardClass("active")} ${styles.accentGreen}`}
        onClick={isClickable ? () => onStatusClick?.("active") : undefined}
        role={isClickable ? "button" : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onKeyDown={isClickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStatusClick?.("active"); } } : undefined}
        title="Khách hàng đang hoạt động"
      >
        <div className={styles.cardHeader}>
          <Icon iconName="SkypeCircleCheck" className={`${styles.cardIcon} ${styles.iconGreen}`} />
          <span className={styles.cardLabel} title="Khách hàng đang hoạt động">
            <span className={styles.labelFull}>Khách hàng đang hoạt động</span>
            <span className={styles.labelShort}>Đang hoạt động</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {isLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{activeCount}</span>
          )}
        </div>
      </div>

      {/* KHÁCH HÀNG KHÔNG HOẠT ĐỘNG */}
      <div
        className={`${getCardClass("inactive")} ${styles.accentRed}`}
        onClick={isClickable ? () => onStatusClick?.("inactive") : undefined}
        role={isClickable ? "button" : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onKeyDown={isClickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStatusClick?.("inactive"); } } : undefined}
        title="Khách hàng không hoạt động"
      >
        <div className={styles.cardHeader}>
          <Icon iconName="Blocked2" className={`${styles.cardIcon} ${styles.iconRed}`} />
          <span className={styles.cardLabel} title="Khách hàng không hoạt động">
            <span className={styles.labelFull}>Khách hàng không hoạt động</span>
            <span className={styles.labelShort}>Không hoạt động</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {isLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{inactiveCount}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default CategoryMetricCards;
