import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IMyProjectStatus } from "../../viewmodels/useWorklogListVM";
import styles from "./MyProjectsPanel.module.scss";

interface IMyProjectsPanelProps {
  projectStatuses: IMyProjectStatus[];
  currentWeek: number;
  currentYear: number;
  onAddWorklog: (projectId: number) => void;
}

const MyProjectsPanel: React.FC<IMyProjectsPanelProps> = ({
  projectStatuses,
  currentWeek,
  currentYear,
  onAddWorklog,
}) => {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = React.useState(false);

  if (projectStatuses.length === 0) return null;

  const unreportedCount = projectStatuses.filter((s) => !s.hasWorklogThisWeek).length;

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader} onClick={() => setCollapsed((c) => !c)}>
        <div className={styles.panelTitle}>
          <Icon iconName="ProjectDocument" className={styles.titleIcon} />
          <span>Dự án của tôi</span>
          <span className={styles.badge}>{projectStatuses.length}</span>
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
          {projectStatuses.map(({ project, hasWorklogThisWeek }) => (
            <div
              key={project.id}
              className={`${styles.projectRow} ${hasWorklogThisWeek ? styles.reported : styles.unreported}`}
            >
              <div className={styles.projectInfo}>
                <div className={styles.projectMeta}>
                  <span className={styles.projectCode}>{project.internalCode}</span>
                  {project.progressTitle && (
                    <span className={styles.progressTag}>{project.progressTitle}</span>
                  )}
                </div>
                <span className={styles.projectName}>{project.title}</span>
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
                    onClick={() => onAddWorklog(project.id)}
                    title="Thêm nhật ký cho dự án này"
                  >
                    <Icon iconName="Add" />
                    Báo cáo ngay
                  </button>
                )}
                <button
                  type="button"
                  className={styles.detailBtn}
                  onClick={() => navigate(`/projects/${project.id}`)}
                  title="Xem chi tiết dự án"
                >
                  <Icon iconName="OpenInNewWindow" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyProjectsPanel;
