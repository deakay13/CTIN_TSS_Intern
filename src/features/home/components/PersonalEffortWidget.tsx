import * as React from "react";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "../pages/HomePage.module.scss";
import { HomeCell } from "./HomeCell";
import type { IHomeWidgetProps } from "./homeDashboard.types";

export const PersonalEffortWidget: React.FC<IHomeWidgetProps> = ({
  size,
  loading,
  effortError,
  personalEffort,
  effortLimit,
  onOpenReports,
}) => {
  const safeEffortLimit = effortLimit > 0 ? effortLimit : 1;
  const progressWidth = `${Math.min((personalEffort / safeEffortLimit) * 100, 100)}%`;
  const remainingEffort = Math.max(effortLimit - personalEffort, 0);
  const feedback =
    personalEffort < effortLimit
      ? {
          type: "warning" as const,
          message: `Bạn còn thiếu ${remainingEffort.toFixed(1)} ngày để đạt mục tiêu tuần này.`,
        }
      : {
          type: "success" as const,
          message: "Bạn đã đạt mục tiêu effort tuần này.",
        };

  return (
    <HomeCell
      title="Effort tuần này"
      iconName="Clock"
      size={size}
      isLoading={loading}
      onClick={onOpenReports}
    >
      {effortError ? (
        <InlineAlert type="error" message={effortError} className={styles.widgetAlert} />
      ) : (
        <>
          <div className={styles.widgetStat}>
            <div className={styles.widgetStatValue}>
              {personalEffort.toFixed(1)}
              <span className={styles.widgetStatSuffix}>/ {effortLimit.toFixed(1)} ngày</span>
            </div>
            <p className={styles.widgetStatMeta}>Theo dõi effort cá nhân trong tuần hiện tại.</p>
          </div>

          <div className={styles.progressStrip} aria-hidden="true">
            <span className={styles.progressFill} style={{ width: progressWidth }} />
          </div>

          <InlineAlert
            type={feedback.type}
            message={feedback.message}
            className={styles.widgetAlert}
          />
        </>
      )}
    </HomeCell>
  );
};
