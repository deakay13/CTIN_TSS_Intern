import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { SidePanel } from "@core/ui/SidePanel";
import type { IWorklog, IWeeklyReport } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import WorklogRepository from "../../repositories/WorklogRepository";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { safeAction, createLogger } from "@core/helper";
import styles from "./EmployeeWorklogPanel.module.scss";

const logger = createLogger("EmployeeWorklogPanel");

interface IEmployeeWorklogPanelProps {
  isOpen: boolean;
  onClose: () => void;
  report: IWeeklyReport | null;
  context: WebPartContext;
}

const ACCENT_CLASS: Record<string, string> = {
  Project: styles.accentProject,
  Learning: styles.accentLearning,
  Seminar: styles.accentSeminar,
  Other: styles.accentOther,
};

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
          <span className={styles.summaryNumber}>{report.totalEffort}</span>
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
              {/* Gradient top accent */}
              <div className={`${styles.cardAccent} ${ACCENT_CLASS[w.activityType] || ""}`} />

              <div className={styles.cardInner}>
                {/* Badge + Effort */}
                <div className={styles.cardTopRow}>
                  <span className={`${styles.typeBadge} ${BADGE_CLASS[w.activityType] || ""}`}>
                    {ACTIVITY_TYPE_LABELS[w.activityType] || "—"}
                  </span>
                  <span className={styles.effort}>
                    {w.effort} <span>ngày</span>
                  </span>
                </div>

                {/* Title */}
                <div className={styles.cardTitle}>
                  {w.projectTitle || w.planTitle || "—"}
                </div>

                {/* Info grid */}
                {(w.phaseTitle || w.statusTitle || w.categoryTitle) && (
                  <div className={styles.infoGrid}>
                    {w.phaseTitle && (
                      <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Giai đoạn</span>
                        <span className={styles.infoValue}>{w.phaseTitle}</span>
                      </div>
                    )}
                    {w.statusTitle && (
                      <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Trạng thái</span>
                        <span className={styles.infoValue}>{w.statusTitle}</span>
                      </div>
                    )}
                    {w.categoryTitle && (
                      <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Công nghệ</span>
                        <span className={styles.infoValue}>{w.categoryTitle}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Description */}
                <div className={styles.description}>{w.description}</div>

                {/* Risk & Next Plan notes */}
                {(w.risk || w.nextPlan) && (
                  <div className={styles.notes}>
                    {w.risk && (
                      <div className={`${styles.note} ${styles.noteRisk}`}>
                        <Icon iconName="Warning" className={styles.noteIcon} />
                        <span>{w.risk}</span>
                      </div>
                    )}
                    {w.nextPlan && (
                      <div className={`${styles.note} ${styles.notePlan}`}>
                        <Icon iconName="Forward" className={styles.noteIcon} />
                        <span>{w.nextPlan}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </SidePanel>
  );
};

export default EmployeeWorklogPanel;
