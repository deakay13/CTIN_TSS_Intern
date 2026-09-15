import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Shimmer } from "@fluentui/react/lib/Shimmer";
import styles from "../../styles/CatalogMetricCards.module.scss";

export interface IProjectMetricCardsProps {
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  expiredCount: number;
  isLoading?: boolean;
  activeStatus?: string;
  onStatusClick?: (status: string) => void;
}

export const ProjectMetricCards: React.FC<IProjectMetricCardsProps> = ({ 
  totalCount,
  activeCount,
  inactiveCount: _inactiveCount,
  expiredCount,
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
      {/* TỔNG SỐ DỰ ÁN */}
      <div
        className={`${getCardClass()} ${styles.accentBlue}`}
        onClick={isClickable ? () => onStatusClick?.("all") : undefined}
        role={isClickable ? "button" : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onKeyDown={isClickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStatusClick?.("all"); } } : undefined}
        title="Tổng số dự án"
      >
        <div className={styles.cardHeader}>
          <Icon iconName="ProjectCollection" className={`${styles.cardIcon} ${styles.iconBlue}`} />
          <span className={styles.cardLabel} title="Tổng số dự án">
            <span className={styles.labelFull}>Tổng số dự án</span>
            <span className={styles.labelShort}>Tổng dự án</span>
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

      {/* DỰ ÁN ĐANG HOẠT ĐỘNG */}
      <div
        className={`${getCardClass("active")} ${styles.accentGreen}`}
        onClick={isClickable ? () => onStatusClick?.("active") : undefined}
        role={isClickable ? "button" : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onKeyDown={isClickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStatusClick?.("active"); } } : undefined}
        title="Dự án đang hoạt động"
      >
        <div className={styles.cardHeader}>
          <Icon iconName="Play" className={`${styles.cardIcon} ${styles.iconGreen}`} />
          <span className={styles.cardLabel} title="Dự án đang hoạt động">
            <span className={styles.labelFull}>Dự án đang hoạt động</span>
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

      {/* DỰ ÁN ĐÃ HẾT HẠN */}
      <div
        className={`${getCardClass("expired")} ${styles.accentRed}`}
        onClick={isClickable ? () => onStatusClick?.("expired") : undefined}
        role={isClickable ? "button" : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onKeyDown={isClickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStatusClick?.("expired"); } } : undefined}
        title="Dự án đã hết hạn"
      >
        <div className={styles.cardHeader}>
          <Icon iconName="StopSolid" className={`${styles.cardIcon} ${styles.iconRed}`} />
          <span className={styles.cardLabel} title="Dự án đã hết hạn">
            <span className={styles.labelFull}>Dự án đã hết hạn</span>
            <span className={styles.labelShort}>Đã hết hạn</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {isLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{expiredCount}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectMetricCards;
