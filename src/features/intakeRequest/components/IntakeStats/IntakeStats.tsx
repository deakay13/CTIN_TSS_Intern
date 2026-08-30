import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./IntakeStats.module.scss";

export interface IIntakeStatsProps {
  totalRequests: number;
  pendingRequests: number;
  criticalRequests: number;
  needsInfoRequests: number;
  unrepliedRequests: number;
}

export const IntakeStats: React.FC<IIntakeStatsProps> = ({
  totalRequests,
  pendingRequests,
  criticalRequests,
  needsInfoRequests,
  unrepliedRequests,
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

      {/* Card 2: Confirmed / Pending */}
      <div className={styles.statCard}>
        <div className={styles.cardContent}>
          <div className={styles.infoGroup}>
            <span className={styles.cardLabel}>Đã xác nhận chờ xử lý</span>
            <div className={styles.valueRow}>
              <span className={styles.cardValue}>{pendingRequests}</span>
              <span className={`${styles.badge} ${styles.yellowBadge}`}>Cần xử lý</span>
            </div>
          </div>
          <div className={`${styles.iconCircle} ${styles.yellowIcon}`}>
            <Icon iconName="Clock" />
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

      {/* Card 5: Needs Info */}
      <div className={styles.statCard}>
        <div className={styles.cardContent}>
          <div className={styles.infoGroup}>
            <span className={styles.cardLabel}>Thiếu thông tin</span>
            <div className={styles.valueRow}>
              <span className={styles.cardValue}>{needsInfoRequests}</span>
              <span className={`${styles.badge} ${styles.purpleBadge}`}>Cần bổ sung</span>
            </div>
          </div>
          <div className={`${styles.iconCircle} ${styles.purpleIcon}`}>
            <Icon iconName="InfoSolid" />
          </div>
        </div>
      </div>

      {/* Card 6: Unreplied */}
      <div className={styles.statCard}>
        <div className={styles.cardContent}>
          <div className={styles.infoGroup}>
            <span className={styles.cardLabel}>Chưa phản hồi Email</span>
            <div className={styles.valueRow}>
              <span className={styles.cardValue}>{unrepliedRequests}</span>
              <span className={`${styles.badge} ${styles.grayBadge}`}>Cần gửi mail</span>
            </div>
          </div>
          <div className={`${styles.iconCircle} ${styles.grayIcon}`}>
            <Icon iconName="Mail" />
          </div>
        </div>
      </div>
    </div>
  );
};
