import * as React from "react";
import { InlineAlert } from "@core/ui/InlineAlert";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import styles from "./PersonalEffortWidget.module.scss";
import { HomeCell } from "../HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../HomeDashboardContext";

export const PersonalEffortWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { loading, effortError, personalEffort, effortLimit, role, managerSummary } =
    useHomeDashboard();
  const isManagedScope = role === SRMRole.Manager || role === SRMRole.UnitManager;
  const scopeLabel =
    role === SRMRole.Manager
      ? "toàn trung tâm"
      : role === SRMRole.UnitManager
        ? "toàn phòng"
        : "cá nhân";
  const displayedEffort = isManagedScope ? managerSummary.totalEffort : personalEffort;
  const headcount = isManagedScope
    ? managerSummary.totalHeadcount || managerSummary.headcount
    : 1;
  const displayedEffortLimit = effortLimit * Math.max(headcount, 1);
  const safeEffortLimit = displayedEffortLimit > 0 ? displayedEffortLimit : 1;
  const progressWidth = `${Math.min((displayedEffort / safeEffortLimit) * 100, 100)}%`;
  const remainingEffort = Math.max(displayedEffortLimit - displayedEffort, 0);

  let feedback;
  if (displayedEffort < displayedEffortLimit / 2) {
    feedback = {
      type: "error" as const,
      message: `Cảnh báo: ${scopeLabel} còn thiếu ${remainingEffort.toFixed(1)} giờ để đạt mục tiêu tuần này.`,
    };
  } else if (displayedEffort < displayedEffortLimit) {
    feedback = {
      type: "warning" as const,
      message: `${scopeLabel} còn thiếu ${remainingEffort.toFixed(1)} giờ để đạt mục tiêu tuần này.`,
    };
  } else {
    feedback = {
      type: "success" as const,
      message: `${scopeLabel} đã đạt mục tiêu effort tuần này.`,
    };
  }

  return (
    <HomeCell
      title="Effort tuần này"
      iconName="Clock"
      size={size}
      isLoading={loading}
      errorMessage={effortError}
    >
      <>
          <div className={styles.widgetStat}>
            <div className={styles.widgetStatValue}>
              {displayedEffort.toFixed(1)}
              <span className={styles.widgetStatSuffix}>
                / {displayedEffortLimit.toFixed(1)} giờ
              </span>
            </div>
            <p className={styles.widgetStatMeta}>
              {`Theo dõi effort ${scopeLabel} trong tuần này.`}
            </p>
          </div>

          <div className={styles.progressStrip} aria-hidden="true">
            <span className={styles.progressFill} style={{ width: progressWidth }} />
          </div>

          <InlineAlert
            type={feedback.type}
            message={feedback.message}
            className={styles.feedbackAlert}
          />
        </>
    </HomeCell>
  );
};
