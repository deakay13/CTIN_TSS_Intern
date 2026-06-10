import * as React from "react";
import type { IPlan } from "../../../models/IPlan";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PaginationControls } from "@core/ui";
import styles from "../ListPage.module.scss";

interface IPlanListDesktopProps {
  paginatedItems: IPlan[];
  columns: Column<IPlan>[];
  isFirstLoad: boolean;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
  onRowClick: (p: IPlan) => void;
}

export const PlanListDesktop: React.FC<IPlanListDesktopProps> = ({
  paginatedItems,
  columns,
  isFirstLoad,
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  setCurrentPage,
  setPageSize,
  onRowClick,
}) => {
  return (
    <div className={styles.tableWrap}>
      <DataTable
        items={paginatedItems}
        columns={columns}
        loading={isFirstLoad}
        compact
        wrapperStyle={{ maxHeight: "none" }}
        onRowClick={onRowClick}
        emptyTitle="Chưa có kế hoạch nào"
        emptyDescription={
          paginatedItems.length === 0
            ? "Không tìm thấy kế hoạch phù hợp với từ khóa tìm kiếm hoặc bộ lọc."
            : "Thêm kế hoạch mới để bắt đầu quản lý."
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

export default PlanListDesktop;
