import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./TicketIntakeStats.module.scss";

export interface ITicketIntakeStatsProps {
  totalRequests: number;
  newRequests: number;
  acknowledgedRequests: number;
  criticalRequests: number;
}

export const TicketIntakeStats: React.FC<ITicketIntakeStatsProps> = ({
  totalRequests,
  newRequests,
  acknowledgedRequests,
  criticalRequests,
}) => {
  return (
    <div className={styles.statsGrid}>
      {/* Card 1: Total Requests */}
      <div className={styles.statCard}>
        <div className={styles.cardContent}>
          <div className={styles.infoGroup}>
            <span className={styles.cardLabel}>Tổng yêu cầu tiếp nhận</span>
            <div className={styles.valueRow}>
              <span className={styles.cardValue}>{totalRequests}</span>
            </div>
          </div>
          <div className={`${styles.iconCircle} ${styles.blueIcon}`}>
            <Icon iconName="Message" />
          </div>
        </div>
      </div>

      {/* Card 2: New / Pending */}
      <div className={styles.statCard}>
        <div className={styles.cardContent}>
          <div className={styles.infoGroup}>
            <span className={styles.cardLabel}>Yêu cầu mới tiếp nhận</span>
            <div className={styles.valueRow}>
              <span className={styles.cardValue}>{newRequests}</span>
              <span className={`${styles.badge} ${styles.yellowBadge}`}>Chờ xử lý</span>
            </div>
          </div>
          <div className={`${styles.iconCircle} ${styles.yellowIcon}`}>
            <Icon iconName="Clock" />
          </div>
        </div>
      </div>

      {/* Card 3: Acknowledged / Complete */}
      <div className={styles.statCard}>
        <div className={styles.cardContent}>
          <div className={styles.infoGroup}>
            <span className={styles.cardLabel}>Đã xử lý & Đối soát</span>
            <div className={styles.valueRow}>
              <span className={styles.cardValue}>{acknowledgedRequests}</span>
              <span className={`${styles.badge} ${styles.greenBadge}`}>Hoàn tất</span>
            </div>
          </div>
          <div className={`${styles.iconCircle} ${styles.greenIcon}`}>
            <Icon iconName="CheckMark" />
          </div>
        </div>
      </div>

      {/* Card 4: Critical / Action Required */}
      <div className={styles.statCard}>
        <div className={styles.cardContent}>
          <div className={styles.infoGroup}>
            <span className={styles.cardLabel}>Sự cố / Khẩn cấp</span>
            <div className={styles.valueRow}>
              <span className={styles.cardValue}>{criticalRequests}</span>
              <span className={`${styles.badge} ${styles.redBadge}`}>Cần chú ý</span>
            </div>
          </div>
          <div className={`${styles.iconCircle} ${styles.redIcon}`}>
            <Icon iconName="Warning" />
          </div>
        </div>
      </div>
    </div>
  );
};
