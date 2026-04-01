import * as React from "react";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "../pages/HomePage.module.scss";
import { HomeCell } from "./HomeCell";
import type { IHomeWidgetProps } from "./homeDashboard.types";

export const ManagerSummaryWidget: React.FC<IHomeWidgetProps> = ({
  size,
  loading,
  managerError,
  managerSummary,
  managerCardTitle,
  onOpenWeeklyReports,
}) => (
  <HomeCell
    title={managerCardTitle}
    iconName="Teamwork"
    size={size}
    isLoading={loading}
    onClick={onOpenWeeklyReports}
  >
    {managerError ? (
      <InlineAlert type="error" message={managerError} className={styles.widgetAlert} />
    ) : (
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
    )}
  </HomeCell>
);
