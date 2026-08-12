import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import styles from "./TicketQueuePagination.module.scss";

export interface ITicketQueuePaginationProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  currentItemCount: number;
  hasNextPage: boolean;
  pageSizeOptions: readonly number[];
  onNextPage(): void;
  onPreviousPage(): void;
  onPageSizeChange(pageSize: number): void;
}

/** Ticket-local presentation over the shared paging state; avoids altering core pagination UI. */
export const TicketQueuePagination: React.FC<ITicketQueuePaginationProps> = ({
  currentPage,
  pageSize,
  totalItems,
  currentItemCount,
  hasNextPage,
  pageSizeOptions,
  onNextPage,
  onPreviousPage,
  onPageSizeChange,
}) => {
  const start = (currentPage - 1) * pageSize + 1;
  const end = start + currentItemCount - 1;
  const isFirstPage = currentPage === 1;

  return (
    <nav className={styles.pagination} aria-label="Phân trang phiếu yêu cầu">
      <span className={styles.summary}>Hiển thị {currentItemCount ? start : 0}–{currentItemCount ? end : 0} / {totalItems} phiếu</span>
      <div className={styles.controls} aria-label="Điều hướng trang">
        <ActionButton aria-label="Trang trước" disabled={isFirstPage} iconName="ChevronLeft" onClick={onPreviousPage} size="small" variant="icon" />
        <strong>Trang {currentPage}</strong>
        <ActionButton aria-label="Trang sau" disabled={!hasNextPage} iconName="ChevronRight" onClick={onNextPage} size="small" variant="icon" />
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

