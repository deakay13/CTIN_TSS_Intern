import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { SidePanel } from "@core/ui/SidePanel";
import type { IWorklog, IWeeklyReport } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import WorklogRepository from "../../repositories/WorklogRepository";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  safeAction,
  createLogger,
  formatEffortDays,
  formatEffortWithDayUnit,
} from "@core/helper";
import styles from "./EmployeeWorklogPanel.module.scss";

const logger = createLogger("EmployeeWorklogPanel");

interface IEmployeeWorklogPanelProps {
  isOpen: boolean;
  onClose: () => void;
  report: IWeeklyReport | null;
  context: WebPartContext;
  worklogId?: number | null;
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
  worklogId,
}) => {
  const [worklogs, setWorklogs] = React.useState<IWorklog[]>([]);
  const [loading, setLoading] = React.useState(false);
  const repoRef = React.useRef(new WorklogRepository(context));
  const navigate = useNavigate();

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
        let data = result.data || [];
        if (worklogId) {
          data = data.filter((w) => Number(w.id) === Number(worklogId));
        }
        setWorklogs(data);
      } else {
        logger.error("Failed to load worklogs:", result.error);
      }
      setLoading(false);
    };

    void fetch();
  }, [isOpen, report?.employeeEmail, report?.week, report?.year, worklogId]);

  if (!report) return null;

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title={worklogId ? `${report.employeeName} - Chi tiết ghi nhận` : report.employeeName}
      headerIcon="ContactCard"
      width="wide"
    >
      {/* ── Summary ── */}
      {!worklogId && (
        <div className={styles.summaryBar}>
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
      )}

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
                    <span>{formatEffortWithDayUnit(w.effort)}</span>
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

                {w.statusTitle && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>Kết quả dự án</dt>
                    <dd className={styles.fieldValue}>{w.statusTitle}</dd>
                  </div>
                )}
                
                {w.categoryTitle && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>Công nghệ</dt>
                    <dd className={styles.fieldValue}>{w.categoryTitle}</dd>
                  </div>
                )}

                {w.description && (
                  <div className={styles.field}>
                    <dt className={styles.fieldLabel}>Công việc thực hiện trong Tuần</dt>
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

                {w.recommendation && (
                  <div className={styles.recBox}>
                    <div className={styles.recHeader}>
                      <Icon iconName="Feedback" /> Đề xuất / kiến nghị
                    </div>
                    <p className={styles.recText}>{w.recommendation}</p>
                  </div>
                )}

                {w.projectId && (
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => {
                      onClose();
                      navigate(`/projects`, {
                        state: { openProjectId: w.projectId, activeTab: "report", fromReports: true },
                      });
                    }}
                  >
                    <Icon iconName="ProjectCollection" style={{ marginRight: 6 }} />
                    Xem báo cáo dự án
                  </button>
                )}
              </div>
          ))}
        </div>
      )}
    </SidePanel>
  );
};

export default EmployeeWorklogPanel;
