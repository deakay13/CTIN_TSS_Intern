import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { MobilePaginationControls } from "../paginationmobile";
import styles from "./Pagination.module.scss";

export interface IPaginationProps {
  items: any[];
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  className?: string;
}

export interface IPaginationResult<T> {
  paginatedItems: T[];
  currentPage: number;
  totalPages: number;
  pageSize: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

export function usePagination<T>(
  items: T[],
  initialPageSize: number = 20,
  dependencies: any[] = [],
): IPaginationResult<T> {
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(initialPageSize);

  const totalPages = React.useMemo(() => {
    return Math.max(1, Math.ceil(items.length / pageSize));
  }, [items.length, pageSize]);

  // Synchronously adjust currentPage if it exceeds totalPages to avoid intermediate blank renders
  if (currentPage > totalPages) {
    setCurrentPage(totalPages);
  }

  const paginatedItems = React.useMemo(() => {
    const activePage = Math.min(currentPage, totalPages);
    const startIndex = (activePage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return items.slice(startIndex, endIndex);
  }, [items, currentPage, totalPages, pageSize]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [items.length, pageSize, ...dependencies]);

  return {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  };
}

export interface IPaginationControlsProps {
  mode?: "offset";
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  className?: string;
  unit?: string;
}

export interface ICursorPaginationControlsProps {
  mode: "cursor";
  currentPage: number;
  pageSize: number;
  totalItems: number;
  pageItemCount: number;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
  unit?: string;
}

export const PaginationControls: React.FC<IPaginationControlsProps | ICursorPaginationControlsProps> = (props) => {
  const isMobile = useIsMobile();

  if (props.mode === "cursor") {
    const {
      currentPage,
      pageSize,
      totalItems,
      pageItemCount,
      canPrevious,
      canNext,
      onPrevious,
      onNext,
      onPageSizeChange,
      pageSizeOptions = [10, 20, 50],
      className,
      unit = "dòng",
    } = props;
    const startItem = (currentPage - 1) * pageSize + 1;
    const endItem = Math.min(startItem + pageItemCount - 1, totalItems);
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    return (
      <div className={`${styles.paginationContainer} ${className || ""}`}>
        <div aria-live="polite" className={styles.paginationInfo}>
          Hiển thị {startItem} - {endItem} / {totalItems} {unit}
        </div>

        <div className={styles.paginationControls}>
          <button
            aria-label="Trang trước"
            className={styles.paginationButton}
            disabled={!canPrevious}
            onClick={onPrevious}
            title="Trang trước"
            type="button"
          >
            ‹
          </button>

          <span aria-live="polite" className={styles.pageIndicator}>Trang {currentPage} / {totalPages}</span>

          <button
            aria-label="Trang sau"
            className={styles.paginationButton}
            disabled={!canNext}
            onClick={onNext}
            title="Trang sau"
            type="button"
          >
            ›
          </button>
        </div>

        <div className={styles.pageSizeSelector}>
          <label>Số dòng:
            <select
              aria-label="Số dòng mỗi trang"
              className={styles.pageSizeSelect}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              value={pageSize}
            >
              {Array.from(new Set([...pageSizeOptions, pageSize])).map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        </div>
      </div>
    );
  }

  if (isMobile) {
    return <MobilePaginationControls {...props} />;
  }

  const {
    currentPage,
    totalPages,
    pageSize,
    totalItems,
    pageSizeOptions = [10, 20, 50, 100],
    onPageChange,
    onPageSizeChange,
    className,
    unit = "bản ghi",
  } = props;

  if (totalItems === 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  return (
    <div className={`${styles.paginationContainer} ${className || ""}`}>
      <div className={styles.paginationInfo}>
        Hiển thị {startItem} - {endItem} / {totalItems} {unit}
      </div>

      <div className={styles.paginationControls}>
        <button type="button"
          className={styles.paginationButton}
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          title="Trang đầu"
        >
          ⟪
        </button>
        <button type="button"
          className={styles.paginationButton}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          title="Trang trước"
        >
          ‹
        </button>

        <span className={styles.pageIndicator}>
          Trang {currentPage} / {totalPages}
        </span>

        <button type="button"
          className={styles.paginationButton}
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          title="Trang sau"
        >
          ›
        </button>
        <button type="button"
          className={styles.paginationButton}
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          title="Trang cuối"
        >
          ⟫
        </button>
      </div>

      <div className={styles.pageSizeSelector}>
        <label>Số dòng:</label>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className={styles.pageSizeSelect}
        >
          {Array.from(new Set([...pageSizeOptions, pageSize])).sort((a, b) => a - b).map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

export default PaginationControls;
