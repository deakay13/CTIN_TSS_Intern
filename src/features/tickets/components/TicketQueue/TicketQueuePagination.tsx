import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import styles from "./TicketQueuePagination.module.scss";

export interface ITicketQueuePaginationProps {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  pageSizeOptions: readonly number[];
  onPageChange(page: number): void;
  onPageSizeChange(pageSize: number): void;
}

/** Ticket-local presentation over the shared paging state; avoids altering core pagination UI. */
export const TicketQueuePagination: React.FC<ITicketQueuePaginationProps> = ({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
}) => {
  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);
  const isFirstPage = currentPage === 1;
  const isLastPage = currentPage === totalPages;

  return (
    <nav className={styles.pagination} aria-label="Phân trang phiếu yêu cầu">
      <span className={styles.summary}>Hiển thị {start}–{end} / {totalItems} phiếu</span>
      <div className={styles.controls} aria-label="Điều hướng trang">
        <ActionButton aria-label="Trang đầu" disabled={isFirstPage} iconName="DoubleChevronLeft" onClick={() => onPageChange(1)} size="small" variant="icon" />
        <ActionButton aria-label="Trang trước" disabled={isFirstPage} iconName="ChevronLeft" onClick={() => onPageChange(currentPage - 1)} size="small" variant="icon" />
        <strong>Trang {currentPage} / {totalPages}</strong>
        <ActionButton aria-label="Trang sau" disabled={isLastPage} iconName="ChevronRight" onClick={() => onPageChange(currentPage + 1)} size="small" variant="icon" />
        <ActionButton aria-label="Trang cuối" disabled={isLastPage} iconName="DoubleChevronRight" onClick={() => onPageChange(totalPages)} size="small" variant="icon" />
      </div>
      <div className={styles.pageSize}>
        <span>Số dòng:</span>
        <DropdownField
          className={styles.pageSizeField}
          label=""
          onChange={(value) => onPageSizeChange(Number(value))}
          options={pageSizeOptions.map((size) => ({ value: String(size), label: String(size) }))}
          value={String(pageSize)}
        />
      </div>
    </nav>
  );
};

