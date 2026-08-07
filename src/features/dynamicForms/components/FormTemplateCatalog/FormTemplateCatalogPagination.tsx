import * as React from "react";
import { Dropdown, type IDropdownOption } from "@fluentui/react";
import styles from "./FormTemplateCatalogPagination.module.scss";

export interface IFormTemplateCatalogPaginationProps {
  pageIndex: number;
  pageSize: number;
  totalPages: number;
  totalItems: number;
  onPageChange(pageIndex: number): void;
  onPageSizeChange(pageSize: number): void;
}

const PAGE_SIZE_OPTIONS: IDropdownOption[] = [
  { key: 5, text: "5" },
  { key: 10, text: "10" },
  { key: 20, text: "20" },
];

export const FormTemplateCatalogPagination: React.FC<IFormTemplateCatalogPaginationProps> = ({
  pageIndex,
  pageSize,
  totalPages,
  totalItems,
  onPageChange,
  onPageSizeChange,
}) => {
  const startItem = totalItems === 0 ? 0 : (pageIndex - 1) * pageSize + 1;
  const endItem = Math.min(pageIndex * pageSize, totalItems);

  const renderPageNumbers = (): React.ReactNode => {
    const pages: number[] = [];
    const maxVisible = 5;
    let startPage = Math.max(1, pageIndex - Math.floor(maxVisible / 2));
    let endPage = startPage + maxVisible - 1;

    if (endPage > totalPages) {
      endPage = totalPages;
      startPage = Math.max(1, endPage - maxVisible + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    return pages.map((page) => (
      <button
        key={page}
        type="button"
        className={`${styles.pageButton} ${
          page === pageIndex ? styles.pageButtonActive : ""
        }`}
        onClick={() => onPageChange(page)}
      >
        {page}
      </button>
    ));
  };

  return (
    <div className={styles.paginationContainer}>
      <div className={styles.leftSummaryGroup}>
        <span className={styles.summaryText}>
          Hiển thị{" "}
          <span className={styles.highlightNumber}>{startItem}</span> -{" "}
          <span className={styles.highlightNumber}>{endItem}</span> trong tổng số{" "}
          <span className={styles.highlightNumber}>{totalItems}</span> mẫu biểu mẫu
        </span>

        <div className={styles.pageSizeDropdown}>
          <span className={styles.dropdownLabel}>Hiển thị:</span>
          <Dropdown
            options={PAGE_SIZE_OPTIONS}
            selectedKey={pageSize}
            onChange={(_event, option) => {
              if (option) onPageSizeChange(Number(option.key));
            }}
          />
          <span className={styles.dropdownLabel}>/ trang</span>
        </div>
      </div>

      <div className={styles.rightControlsGroup}>
        <button
          type="button"
          className={styles.pageButton}
          disabled={pageIndex <= 1}
          title="Trang trước"
          aria-label="Trang trước"
          onClick={() => onPageChange(pageIndex - 1)}
        >
          ‹
        </button>

        {renderPageNumbers()}

        <button
          type="button"
          className={styles.pageButton}
          disabled={pageIndex >= totalPages}
          title="Trang sau"
          aria-label="Trang sau"
          onClick={() => onPageChange(pageIndex + 1)}
        >
          ›
        </button>
      </div>
    </div>
  );
};
