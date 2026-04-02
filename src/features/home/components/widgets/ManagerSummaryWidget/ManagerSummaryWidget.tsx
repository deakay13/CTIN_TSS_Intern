import * as React from "react";
import styles from "./ManagerSummaryWidget.module.scss";
import { HomeCell } from "../HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../HomeDashboardContext";

export const ManagerSummaryWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { loading, managerError, managerSummary, managerCardTitle } = useHomeDashboard();

  return (
  <HomeCell
    title={managerCardTitle}
    iconName="Teamwork"
    size={size}
    isLoading={loading}
    errorMessage={managerError}
  >
    <div className={styles.summaryStats}>
        <div className={styles.summaryStat}>
          <span className={styles.summaryValue}>{managerSummary.headcount}</span>
          <span className={styles.summaryLabel}>Nhân sự đã log việc</span>
        </div>
        <div className={styles.summaryStat}>
          <span className={styles.summaryValue}>{managerSummary.totalEffort.toFixed(1)}</span>
          <span className={styles.summaryLabel}>Tổng ngày công</span>
        </div>
    </div>
  </HomeCell>
  );
};
