import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IMyPlanStatus } from "../../viewmodels/useWorklogListVM";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import styles from "./MyPlansPanel.module.scss";

interface IMyPlansPanelProps {
  planStatuses: IMyPlanStatus[];
  currentWeek: number;
  currentYear: number;
  onAddWorklog: (planId: number, activityType: string) => void;
}

const MyPlansPanel: React.FC<IMyPlansPanelProps> = ({
  planStatuses,
  currentWeek,
  currentYear,
  onAddWorklog,
}) => {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = React.useState(false);

  if (planStatuses.length === 0) return null;

  const unreportedCount = planStatuses.filter((s) => !s.hasWorklogThisWeek).length;

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader} onClick={() => setCollapsed((c) => !c)}>
        <div className={styles.panelTitle}>
          <Icon iconName="Calendar" className={styles.titleIcon} />
          <span>Kế hoạch của tôi</span>
          <span className={styles.badge}>{planStatuses.length}</span>
          {unreportedCount > 0 && (
            <span className={styles.warnBadge}>
              <Icon iconName="Warning" />
              {unreportedCount} chưa báo cáo
            </span>
          )}
        </div>
        <div className={styles.weekLabel}>
          Tuần {currentWeek}/{currentYear}
        </div>
        <Icon
          iconName={collapsed ? "ChevronDown" : "ChevronUp"}
          className={styles.chevron}
        />
      </div>

      {!collapsed && (
        <div className={styles.projectList}>
          {planStatuses.map(({ plan, hasWorklogThisWeek }) => (
            <div
              key={plan.id}
              className={`${styles.projectRow} ${hasWorklogThisWeek ? styles.reported : styles.unreported}`}
            >
              <div className={styles.projectInfo}>
                <div className={styles.projectMeta}>
                  <span className={`${styles.typeBadge} ${plan.activityType ? (styles as any)[`type${plan.activityType}`] ?? "" : ""}`}>
                    {ACTIVITY_TYPE_LABELS[plan.activityType]}
                  </span>
                  {plan.phaseTitle && (
                    <span className={styles.progressTag}>{plan.phaseTitle}</span>
                  )}
                </div>
                <span className={styles.projectName}>{plan.title}</span>
              </div>

              <div className={styles.projectActions}>
                {hasWorklogThisWeek ? (
                  <span className={styles.reportedBadge}>
                    <Icon iconName="CheckMark" />
                    Đã báo cáo
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.addBtn}
                    onClick={(e) => { e.stopPropagation(); onAddWorklog(plan.id, plan.activityType); }}
                    title="Thêm nhật ký cho kế hoạch này"
                  >
                    <Icon iconName="Add" />
                    Báo cáo ngay
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyPlansPanel;
