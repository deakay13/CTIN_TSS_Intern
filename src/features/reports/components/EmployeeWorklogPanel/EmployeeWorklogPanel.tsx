import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { SidePanel } from "@core/ui/SidePanel";
import type { IWorklog, IWeeklyReport } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import WorklogRepository from "../../repositories/WorklogRepository";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  safeAction,
  createLogger,
  formatEffortDaysFromHours,
  formatEffortWithDayUnitFromHours,
} from "@core/helper";
import styles from "./EmployeeWorklogPanel.module.scss";

const logger = createLogger("EmployeeWorklogPanel");

interface IEmployeeWorklogPanelProps {
  isOpen: boolean;
  onClose: () => void;
  report: IWeeklyReport | null;
  context: WebPartContext;
}

const BADGE_CLASS: Record<string, string> = {
  Project: styles.badgeProject,
  Learning: styles.badgeLearning,
  Seminar: styles.badgeSeminar,
  Other: styles.badgeOther,
};

const EmployeeWorklogPanel: React.FC<IEmployeeWorklogPanelProps> = ({
  isOpen,
  onClose,
  report,
  context,
}) => {
  const [worklogs, setWorklogs] = React.useState<IWorklog[]>([]);
  const [loading, setLoading] = React.useState(false);
  const repoRef = React.useRef(new WorklogRepository(context));

  React.useEffect(() => {
    if (!isOpen || !report) {
      setWorklogs([]);
      return;
    }

    const fetch = async (): Promise<void> => {
      setLoading(true);
      const result = await safeAction(
        () =>
          repoRef.current.getByWeekForEmployee(
            report.week,
            report.year,
            report.employeeEmail,
          ),
        "Tải chi tiết worklog",
      );
      if (result.success) {
        setWorklogs(result.data);
      } else {
        logger.error("Failed to load worklogs:", result.error);
      }
      setLoading(false);
    };

    void fetch();
  }, [isOpen, report?.employeeEmail, report?.week, report?.year]);

  if (!report) return null;

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title={report.employeeName}
      headerIcon="ContactCard"
      width="wide"
    >
      {/* ── Summary ── */}
      <div className={styles.summaryBar}>
        <div className={`${styles.summaryItem} ${styles.summaryAccent}`}>
          <span className={styles.summaryNumber}>{report.totalWorklog}</span>
          <span className={styles.summaryLabel}>Tổng</span>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryNumber}>{formatEffortDaysFromHours(report.totalEffort)}</span>
          <span className={styles.summaryLabel}>Effort</span>
        </div>
        {report.projectCount > 0 && (
          <div className={styles.summaryItem}>
            <span className={styles.summaryNumber}>{report.projectCount}</span>
            <span className={styles.summaryLabel}>Dự án</span>
          </div>
        )}
        {report.learningCount > 0 && (
          <div className={styles.summaryItem}>
            <span className={styles.summaryNumber}>{report.learningCount}</span>
            <span className={styles.summaryLabel}>Học tập</span>
          </div>
        )}
        {report.seminarCount > 0 && (
          <div className={styles.summaryItem}>
            <span className={styles.summaryNumber}>{report.seminarCount}</span>
            <span className={styles.summaryLabel}>Hội thảo</span>
          </div>
        )}
        {report.otherCount > 0 && (
          <div className={styles.summaryItem}>
            <span className={styles.summaryNumber}>{report.otherCount}</span>
            <span className={styles.summaryLabel}>Khác</span>
          </div>
        )}
      </div>

      {/* ── Loading ── */}
      {loading && (
        <div className={styles.loadingState}>
          <Icon iconName="ProgressRingDots" />
          Đang tải chi tiết...
        </div>
      )}

      {/* ── Empty ── */}
      {!loading && worklogs.length === 0 && (
        <div className={styles.emptyState}>
          <Icon iconName="DocumentSearch" className={styles.emptyIcon} />
          <span>Không có worklog nào trong tuần này.</span>
        </div>
      )}

      {/* ── Cards ── */}
      {!loading && worklogs.length > 0 && (
        <div className={styles.worklogList}>
          {worklogs.map((w) => (
              <div key={w.id} className={styles.worklogCard}>
                <div className={styles.field}>
                  <dt className={styles.fieldLabel}>Loại công việc / Thời lượng</dt>
                  <dd className={styles.fieldValue}>
                    <span className={`${styles.typeBadge} ${BADGE_CLASS[w.activityType] || ""}`}>
                      {ACTIVITY_TYPE_LABELS[w.activityType] || "—"}
                    </span>
                    <span>{formatEffortWithDayUnitFromHours(w.effort)}</span>
                  </dd>
                </div>

                <div className={styles.field}>
                  <dt className={styles.fieldLabel}>Tiêu đề (Dự án / Học tập / Khác)</dt>
                  <dd className={styles.fieldValue}>{w.projectTitle || w.planTitle || "—"}</dd>
                </div>

                {w.phaseTitle && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>Giai đoạn</dt>
                    <dd className={styles.fieldValue}>{w.phaseTitle}</dd>
                  </div>
                )}

                {w.currentProgress && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>Tiến độ hiện tại</dt>
                    <dd className={styles.fieldValue}>{w.currentProgress}</dd>
                  </div>
                )}
                
                {w.statusTitle && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>{w.activityType === "Project" ? "Kết quả dự án" : "Trạng thái"}</dt>
                    <dd className={styles.fieldValue}>{w.statusTitle}</dd>
                  </div>
                )}
                
                {w.categoryTitle && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>Danh mục công nghệ</dt>
                    <dd className={styles.fieldValue}>{w.categoryTitle}</dd>
                  </div>
                )}

                {w.description && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>Chi tiết công việc / Kết quả</dt>
                    <dd className={styles.descriptionBox}>{w.description}</dd>
                  </div>
                )}

                {w.risk && (
                  <div className={styles.riskBox}>
                    <div className={styles.riskHeader}>
                      <Icon iconName="Warning" /> Vấn đề rủi ro
                    </div>
                    <p className={styles.riskText}>{w.risk}</p>
                  </div>
                )}

                {w.nextPlan && (
                  <div className={styles.planBox}>
                    <div className={styles.planHeader}>
                      <Icon iconName="Forward" /> Kế hoạch tiếp theo
                    </div>
                    <p className={styles.planText}>{w.nextPlan}</p>
                  </div>
                )}
              </div>
          ))}
        </div>
      )}
    </SidePanel>
  );
};

export default EmployeeWorklogPanel;
