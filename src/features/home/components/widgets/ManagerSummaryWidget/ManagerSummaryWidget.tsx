import * as React from "react";
import { Icon } from "@fluentui/react";
import { formatEffortDaysFromHours } from "@core/helper";
import styles from "./ManagerSummaryWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";

export const ManagerSummaryWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { 
    loading, 
    managerError, 
    managerSummary, 
    managerCardTitle,
    weeklyReports,
    weeklyReportsScopeLabel
  } = useHomeDashboard();

  const totalWorklog = weeklyReports.reduce((sum, r) => sum + (r.totalWorklog || 0), 0);
  const projectEffort = weeklyReports.reduce((sum, r) => sum + (r.projectEffort || 0), 0);
  const learningEffort = weeklyReports.reduce((sum, r) => sum + (r.learningEffort || 0), 0);
  const seminarEffort = weeklyReports.reduce((sum, r) => sum + (r.seminarEffort || 0), 0);
  const otherEffort = weeklyReports.reduce((sum, r) => sum + (r.otherEffort || 0), 0);

  const headcount = managerSummary.headcount;
  const totalEffort = managerSummary.totalEffort;
  const avgEffort = headcount > 0 ? totalEffort / headcount : 0.0;

  const renderContent = () => {
    if (headcount === 0 || totalEffort === 0) {
      return (
        <div className={styles.emptyState}>
          <Icon iconName="Inbox" className={styles.emptyIcon} />
          <span>{`Không có hoạt động nào được ghi nhận cho ${weeklyReportsScopeLabel} trong kỳ.`}</span>
        </div>
      );
    }

    return (
      <div className={styles.widgetContainer}>
        {weeklyReportsScopeLabel && (
          <div className={styles.metaText}>
            Tổng quan {weeklyReportsScopeLabel} trong kỳ hiện tại
          </div>
        )}

        <div className={styles.summaryStats}>
          <div className={styles.summaryStat}>
            <span className={styles.summaryValue}>{managerSummary.totalHeadcount}</span>
            <span className={styles.summaryLabel}>Tổng nhân sự</span>
          </div>
          <div className={styles.summaryStat}>
            <span className={styles.summaryValue}>{formatEffortDaysFromHours(totalEffort)} ngày</span>
            <span className={styles.summaryLabel}>Tổng effort</span>
          </div>
          <div className={styles.summaryStat}>
            <span className={styles.summaryValue}>{formatEffortDaysFromHours(avgEffort)} ngày</span>
            <span className={styles.summaryLabel}>Effort bình quân / nhân sự</span>
          </div>
          <div className={styles.summaryStat}>
            <span className={styles.summaryValue}>{totalWorklog}</span>
            <span className={styles.summaryLabel}>Tổng worklog</span>
          </div>
        </div>

        <div className={styles.activityChips}>
          <div className={styles.activityChip}>
            <span className={styles.chipLabel}>Dự án</span>
            <div className={styles.chipStat}>
              <span className={styles.chipValue}>{formatEffortDaysFromHours(projectEffort)} ngày</span>
              <span className={styles.chipPercent}>({((projectEffort / totalEffort) * 100).toFixed(0)}%)</span>
            </div>
          </div>
          <div className={styles.activityChip}>
            <span className={styles.chipLabel}>Học tập</span>
            <div className={styles.chipStat}>
              <span className={styles.chipValue}>{formatEffortDaysFromHours(learningEffort)} ngày</span>
              <span className={styles.chipPercent}>({((learningEffort / totalEffort) * 100).toFixed(0)}%)</span>
            </div>
          </div>
          <div className={styles.activityChip}>
            <span className={styles.chipLabel}>Hội thảo</span>
            <div className={styles.chipStat}>
              <span className={styles.chipValue}>{formatEffortDaysFromHours(seminarEffort)} ngày</span>
              <span className={styles.chipPercent}>({((seminarEffort / totalEffort) * 100).toFixed(0)}%)</span>
            </div>
          </div>
          <div className={styles.activityChip}>
            <span className={styles.chipLabel}>Khác</span>
            <div className={styles.chipStat}>
              <span className={styles.chipValue}>{formatEffortDaysFromHours(otherEffort)} ngày</span>
              <span className={styles.chipPercent}>({((otherEffort / totalEffort) * 100).toFixed(0)}%)</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <HomeCell
      title={managerCardTitle}
      iconName="Teamwork"
      size={size}
      isLoading={loading}
      errorMessage={managerError}
    >
      {renderContent()}
    </HomeCell>
  );
};
