import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IProject } from "../../../models/IProject";
import { ProjectMobileCard } from "../../../components/ProjectMobileCard/ProjectMobileCard";
import { PaginationControls } from "@core/ui";
import styles from "../ListPage.module.scss";

interface IProjectListMobileProps {
  paginatedItems: IProject[];
  isFirstLoad: boolean;
  localSearch: string;
  hasAnyFilter: boolean;
  highlightedProjectId: number | null;
  openProjectDetail: (project: IProject) => void;
  onEditClick: (project: IProject) => void;
  isManager: boolean;
  handleSyncClick: (project: IProject) => void;
  employees: { id: number; name: string; email: string }[];
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

export const ProjectListMobile: React.FC<IProjectListMobileProps> = ({
  paginatedItems,
  isFirstLoad,
  localSearch,
  hasAnyFilter,
  highlightedProjectId,
  openProjectDetail,
  onEditClick,
  isManager,
  handleSyncClick,
  employees,
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  setCurrentPage,
  setPageSize,
}) => {
  return (
    <div className={styles.mobileCardList}>
      {isFirstLoad ? (
        <div className={styles.mobileLoading}>
          <Icon iconName="ProgressRingDots" style={{ fontSize: 24, color: "#006aad" }} />
          <span>Đang tải dự án...</span>
        </div>
      ) : paginatedItems.length === 0 ? (
        <div className={styles.mobileEmpty}>
          <Icon
            iconName="ProjectDocument"
            style={{ fontSize: 40, color: "#d1d5db", display: "block", marginBottom: 12 }}
          />
          <p style={{ margin: 0, fontWeight: 600, color: "#6b7280" }}>Chưa có dự án nào</p>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#9ca3af" }}>
            {localSearch || hasAnyFilter
               ? "Không tìm thấy dự án phù hợp với bộ lọc hiện tại."
               : "Thêm dự án mới để bắt đầu quản lý."}
          </p>
        </div>
      ) : (
        paginatedItems.map((p) => (
          <ProjectMobileCard
            key={p.id}
            project={p}
            isHighlighted={highlightedProjectId === p.id}
            onOpenProject={openProjectDetail}
            onEditClick={onEditClick}
            onSyncClick={isManager && !p.isSyncedFromPMS ? handleSyncClick : undefined}
            employees={employees}
          />
        ))
      )}

      {paginatedItems.length > 0 && totalPages > 1 && (
        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      )}
    </div>
  );
};

export default ProjectListMobile;
