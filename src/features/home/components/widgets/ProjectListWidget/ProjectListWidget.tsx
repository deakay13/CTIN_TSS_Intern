import * as React from "react";
import styles from "./ProjectListWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";

export const ProjectListWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const {
    loading,
    projectsError,
    trackedProjects,
    projectCardTitle,
    selectedProjectId,
    setSelectedProjectId,
  } = useHomeDashboard();
  const ITEMS_PER_PAGE = 5;
  const [currentPage, setCurrentPage] = React.useState(0);

  const totalPages = Math.ceil(trackedProjects.length / ITEMS_PER_PAGE);

  React.useEffect(() => {
    if (trackedProjects.length === 0) {
      if (selectedProjectId !== null) {
        setSelectedProjectId(null);
      }
      setCurrentPage(0);
      return;
    }

    const validPage = Math.min(currentPage, Math.max(0, totalPages - 1));
    if (validPage !== currentPage) {
      setCurrentPage(validPage);
    }
  }, [trackedProjects.length, currentPage, totalPages]);

  const pagedProjects = trackedProjects.slice(
    currentPage * ITEMS_PER_PAGE,
    (currentPage + 1) * ITEMS_PER_PAGE
  );

  // Dùng ID string để tránh array reference mới mỗi render gây loop
  const pagedProjectIds = pagedProjects.map((p) => p.id).join(",");

  React.useEffect(() => {
    if (pagedProjects.length > 0) {
      const isSelectedInPage = pagedProjects.some((p) => p.id === selectedProjectId);
      if (!isSelectedInPage) {
        setSelectedProjectId(pagedProjects[0].id);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagedProjectIds, selectedProjectId, setSelectedProjectId]);

  const handleNext = () => {
    if (currentPage < totalPages - 1) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handlePrev = () => {
    if (currentPage > 0) {
      setCurrentPage(currentPage - 1);
    }
  };

  return (
    <HomeCell
      title={projectCardTitle}
      iconName="ProjectDocument"
      size={size}
      isLoading={loading}
      errorMessage={projectsError}
      emptyMessage={trackedProjects.length === 0 ? "Không có dự án phù hợp để hiển thị." : null}
    >
      <div className={styles.projectList}>
        {pagedProjects.map((project) => {
          const isActive = project.id === selectedProjectId;
          return (
            <div
              key={project.id}
              className={`${styles.projectItem} ${isActive ? styles.projectItemActive : ""}`}
              onClick={() => {
                setSelectedProjectId(project.id);
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new Event("openProjectHistoryPanel"));
                }
              }}
            >
              <div className={styles.projectInfo}>
                <span className={styles.projectTitle} title={project.title}>
                  {project.title}
                </span>
              </div>
              <span className={styles.projectStatus}>{project.statusTitle || "N/A"}</span>
            </div>
          );
        })}
      </div>

      {trackedProjects.length > ITEMS_PER_PAGE && (
        <div className={styles.pagination}>
          <button type="button" 
            className={styles.pageBtn} 
            onClick={handlePrev} 
            disabled={currentPage === 0}
          >
            <Icon iconName="ChevronLeft" />
          </button>
          <button type="button" 
            className={styles.pageBtn} 
            onClick={handleNext} 
            disabled={currentPage >= totalPages - 1}
          >
            <Icon iconName="ChevronRight" />
          </button>
        </div>
      )}
    </HomeCell>
  );
};
