import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { formatEffortDaysFromHours } from "@core/helper";
import type { IWeeklyReport } from "../../models/IWorklog";
import styles from "./WeeklyReportMobileCard.module.scss";

interface IWeeklyReportMobileCardProps {
  report: IWeeklyReport;
  onClick: () => void;
}

const WeeklyReportMobileCard: React.FC<IWeeklyReportMobileCardProps> = ({
  report,
  onClick,
}) => {
  return (
    <div className={styles.cardWrap} onClick={onClick}>
      <div className={styles.header}>
        <h3 className={styles.employeeName}>
          <Icon iconName="Contact" style={{ color: "#006aad" }} />
          {report.employeeName}
        </h3>
        {/* User requested to keep the week visible */}
        <span className={styles.weekBadge}>Tuần {report.week}</span>
      </div>

      <div className={styles.statsGrid}>
        {/* Tiêu đề cột */}
        <div className={styles.statHeaderRow}>
          <div className={styles.statLabel}></div>
            <div className={styles.statValues}>
              <div className={styles.valueHeader}>Số lượng</div>
              <div className={styles.valueHeader}>Ngày</div>
            </div>
          </div>

        {/* Dự án */}
        <div className={styles.statRow}>
          <div className={styles.statLabel}>
            <Icon iconName="ProjectDocument" /> Dự án
          </div>
          <div className={styles.statValues}>
            <div className={styles.valueItem}>
              <span>{report.projectCount}</span>
            </div>
            <div className={styles.valueItem}>
              <span>{formatEffortDaysFromHours(report.projectEffort)}</span>
            </div>
          </div>
        </div>

        {/* Học tập */}
        <div className={styles.statRow}>
          <div className={styles.statLabel}>
            <Icon iconName="ReadingMode" /> Học tập
          </div>
          <div className={styles.statValues}>
            <div className={styles.valueItem}>
              <span>{report.learningCount}</span>
            </div>
            <div className={styles.valueItem}>
              <span>{formatEffortDaysFromHours(report.learningEffort)}</span>
            </div>
          </div>
        </div>

        {/* Hội thảo */}
        <div className={styles.statRow}>
          <div className={styles.statLabel}>
            <Icon iconName="People" /> Hội thảo
          </div>
          <div className={styles.statValues}>
            <div className={styles.valueItem}>
              <span>{report.seminarCount}</span>
            </div>
            <div className={styles.valueItem}>
              <span>{formatEffortDaysFromHours(report.seminarEffort)}</span>
            </div>
          </div>
        </div>

        {/* Khác */}
        <div className={styles.statRow}>
          <div className={styles.statLabel}>
            <Icon iconName="More" /> Khác
          </div>
          <div className={styles.statValues}>
            <div className={styles.valueItem}>
              <span>{report.otherCount}</span>
            </div>
            <div className={styles.valueItem}>
              <span>{formatEffortDaysFromHours(report.otherEffort)}</span>
            </div>
          </div>
        </div>

        {/* Tổng cộng */}
        <div className={styles.totalRow}>
          <div className={styles.totalLabel}>
            <Icon iconName="CalculatorAddition" style={{ marginRight: 6 }} /> 
            Tổng cộng:
          </div>
          <div className={styles.statValues}>
            <div className={`${styles.valueItem} ${styles.totalHighlight}`}>
              <span>{report.totalWorklog}</span>
            </div>
            <div className={`${styles.valueItem} ${styles.totalHighlight}`}>
              <span>{formatEffortDaysFromHours(report.totalEffort)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WeeklyReportMobileCard;
