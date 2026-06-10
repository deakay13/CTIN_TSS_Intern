import * as React from "react";
import type { IProject } from "../../../models/IProject";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PaginationControls } from "@core/ui";
import styles from "../ListPage.module.scss";

interface IProjectListDesktopProps {
  paginatedItems: IProject[];
  columns: Column<IProject>[];
  isFirstLoad: boolean;
  projectTableScrollRef: React.RefObject<HTMLDivElement>;
  getProjectRowStyle: (project: IProject) => React.CSSProperties | undefined;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
  localSearch: string;
  hasAnyFilter: boolean;
  openProjectPanel: (project: IProject) => void;
}

export const ProjectListDesktop: React.FC<IProjectListDesktopProps> = ({
  paginatedItems,
  columns,
  isFirstLoad,
  projectTableScrollRef,
  getProjectRowStyle,
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  setCurrentPage,
  setPageSize,
  localSearch,
  hasAnyFilter,
  openProjectPanel,
}) => {
  return (
    <div className={styles.tableWrap}>
      <DataTable
        items={paginatedItems}
        columns={columns}
        loading={isFirstLoad}
        compact
        scrollContainerRef={projectTableScrollRef}
        onRowClick={openProjectPanel}
        getRowStyle={getProjectRowStyle}
        emptyTitle="Chưa có dự án nào"
        emptyDescription={
          localSearch || hasAnyFilter
            ? "Không tìm thấy dự án phù hợp với bộ lọc hiện tại."
            : "Thêm dự án mới để bắt đầu quản lý."
        }
      />

      <PaginationControls
        currentPage={currentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        totalItems={totalItems}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
};

export default ProjectListDesktop;
