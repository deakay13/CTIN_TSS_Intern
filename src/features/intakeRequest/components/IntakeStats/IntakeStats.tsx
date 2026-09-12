import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./IntakeStats.module.scss";

export interface IIntakeStatsProps {
  totalRequests: number;
  pendingRequests: number;
  needsInfoRequests: number;
  unrepliedRequests: number;
}

export const IntakeStats: React.FC<IIntakeStatsProps> = ({
  totalRequests,
  pendingRequests,
  needsInfoRequests,
  unrepliedRequests,
}) => {
  return (
    <div className={styles.statsGrid}>
      {/* Card 1: Total Requests */}
      <div className={`${styles.statCard} ${styles.accentBlue} ${styles.totalCard}`}>
        <div className={styles.cardHeader}>
          <Icon iconName="Message" className={`${styles.cardIcon} ${styles.iconBlue}`} />
          <span className={styles.cardLabel} title="Tổng yêu cầu tiếp nhận">
            <span className={styles.labelFull}>Tổng yêu cầu tiếp nhận</span>
            <span className={styles.labelShort}>Tổng yêu cầu</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          <span className={styles.cardValue}>{totalRequests}</span>
        </div>
      </div>

      {/* Card 2: Confirmed / Pending */}
      <div className={`${styles.statCard} ${styles.accentYellow}`}>
        <div className={styles.cardHeader}>
          <Icon iconName="Clock" className={`${styles.cardIcon} ${styles.iconYellow}`} />
          <span className={styles.cardLabel} title="Đã xác nhận chờ xử lý">
            <span className={styles.labelFull}>Đã xác nhận chờ xử lý</span>
            <span className={styles.labelShort}>Đã xác nhận</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          <span className={styles.cardValue}>{pendingRequests}</span>
        </div>
      </div>

      {/* Card 3: Needs Info */}
      <div className={`${styles.statCard} ${styles.accentPurple}`}>
        <div className={styles.cardHeader}>
          <Icon iconName="InfoSolid" className={`${styles.cardIcon} ${styles.iconPurple}`} />
          <span className={styles.cardLabel} title="Thiếu thông tin">
            <span className={styles.labelFull}>Thiếu thông tin</span>
            <span className={styles.labelShort}>Thiếu thông tin</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          <span className={styles.cardValue}>{needsInfoRequests}</span>
        </div>
      </div>

      {/* Card 4: Unreplied */}
      <div className={`${styles.statCard} ${styles.accentGray}`}>
        <div className={styles.cardHeader}>
          <Icon iconName="Mail" className={`${styles.cardIcon} ${styles.iconGray}`} />
          <span className={styles.cardLabel} title="Chưa phản hồi Email">
            <span className={styles.labelFull}>Chưa phản hồi Email</span>
            <span className={styles.labelShort}>Chưa phản hồi</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          <span className={styles.cardValue}>{unrepliedRequests}</span>
        </div>
      </div>
    </div>
  );
};

export default IntakeStats;
