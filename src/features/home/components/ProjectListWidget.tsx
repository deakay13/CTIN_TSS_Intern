import * as React from "react";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "../pages/HomePage.module.scss";
import { HomeCell } from "./HomeCell";
import type { IHomeWidgetProps } from "./homeDashboard.types";

export const ProjectListWidget: React.FC<IHomeWidgetProps> = ({
  size,
  loading,
  projectsError,
  trackedProjects,
  projectCardTitle,
  onOpenProjects,
}) => (
  <HomeCell
    title={projectCardTitle}
    iconName="ProjectDocument"
    size={size}
    isLoading={loading}
    onClick={onOpenProjects}
  >
    {projectsError ? (
      <InlineAlert type="error" message={projectsError} className={styles.widgetAlert} />
    ) : trackedProjects.length === 0 ? (
      <p className={styles.emptyState}>Không có dự án phù hợp để hiển thị.</p>
    ) : (
      <div className={styles.projectList}>
        {trackedProjects.map((project) => (
          <div key={project.id} className={styles.projectItem}>
            <div className={styles.projectInfo}>
              <span className={styles.projectTitle} title={project.title}>
                {project.title}
              </span>
            </div>
            <span className={styles.projectStatus}>{project.statusTitle || "N/A"}</span>
          </div>
        ))}
      </div>
    )}
  </HomeCell>
);
