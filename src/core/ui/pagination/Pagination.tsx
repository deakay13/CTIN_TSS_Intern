import * as React from "react";
import { Dropdown, IDropdownOption, IDropdownStyles } from "@fluentui/react";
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
  initialPageSize: number = 10,
  dependencies: any[] = [],
): IPaginationResult<T> {
  const isMobile = useIsMobile();
  const [currentPage, setCurrentPage] = React.useState(1);
  const [userPageSize, setUserPageSize] = React.useState<number | null>(null);

  const defaultPageSize = React.useMemo(() => {
    if (initialPageSize !== 10) {
      return initialPageSize;
    }
    return isMobile ? 5 : 10;
  }, [initialPageSize, isMobile]);

  const pageSize = userPageSize ?? defaultPageSize;

  const setPageSize = React.useCallback((size: number) => {
    setUserPageSize(size);
  }, []);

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
  hideInfo?: boolean;
  hidePageSize?: boolean;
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
  hideInfo?: boolean;
  hidePageSize?: boolean;
}

const DROPDOWN_STYLES: Partial<IDropdownStyles> = {
  root: { width: 72, display: 'inline-block' },
  title: {
    height: '28px',
    lineHeight: '26px',
    fontSize: '12px',
    fontWeight: '500',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#334155',
    padding: '0 24px 0 8px',
  },
  caretDownWrapper: { height: '26px', lineHeight: '26px', right: 6, color: '#64748b' },
  dropdownItem: { fontSize: '12px', minHeight: '32px', height: '32px', lineHeight: '32px' },
  dropdownItemSelected: { fontSize: '12px', minHeight: '32px', height: '32px', lineHeight: '32px', backgroundColor: '#f1f5f9', color: '#0078d4', fontWeight: '600' },
  callout: { borderRadius: '6px', boxShadow: '0 4px 16px rgba(0, 0, 0, 0.12)', border: '1px solid #e2e8f0' },
};

export const PaginationControls: React.FC<IPaginationControlsProps | ICursorPaginationControlsProps> = (props) => {
  const isMobile = useIsMobile();

  const customPageSizeOptions = props.pageSizeOptions || (isMobile ? [5, 10, 20, 50] : [10, 20, 50, 100]);
  const dropdownOptions: IDropdownOption[] = React.useMemo(() => {
    const sizes = Array.from(new Set([...customPageSizeOptions, props.pageSize])).sort((a, b) => a - b);
    return sizes.map((size) => ({
      key: size,
      text: String(size),
    }));
  }, [customPageSizeOptions, props.pageSize]);

  if (isMobile) {
    if (props.mode === "cursor") {
      const totalPages = Math.max(1, Math.ceil(props.totalItems / props.pageSize));
      return (
        <MobilePaginationControls
          currentPage={props.currentPage}
          totalPages={totalPages}
          pageSize={props.pageSize}
          totalItems={props.totalItems}
          pageSizeOptions={props.pageSizeOptions || [5, 10, 20, 50, 100]}
          onPageChange={(targetPage) => {
            if (targetPage > props.currentPage) props.onNext();
            else if (targetPage < props.currentPage) props.onPrevious();
          }}
          onPageSizeChange={props.onPageSizeChange}
          className={props.className}
        />
      );
    }

    return (
      <MobilePaginationControls
        {...props}
        pageSizeOptions={props.pageSizeOptions || [5, 10, 20, 50, 100]}
      />
    );
  }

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
      className,
      unit = "dòng",
    } = props;
    const startItem = (currentPage - 1) * pageSize + 1;
    const endItem = Math.min(startItem + pageItemCount - 1, totalItems);
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    return (
      <div className={`${styles.paginationContainer} ${className || ""}`}>
        {!props.hideInfo && (
          <div aria-live="polite" className={styles.paginationInfo}>
            Hiển thị {startItem} - {endItem} / {totalItems} {unit}
          </div>
        )}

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

        {!props.hidePageSize && (
          <div className={styles.pageSizeSelector}>
            <label>Số dòng:</label>
            <Dropdown
              ariaLabel="Số dòng mỗi trang"
              selectedKey={pageSize}
              options={dropdownOptions}
              onChange={(_, option) => option && onPageSizeChange(Number(option.key))}
              styles={DROPDOWN_STYLES}
            />
          </div>
        )}
      </div>
    );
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
      {!props.hideInfo && (
        <div className={styles.paginationInfo}>
          Hiển thị {startItem} - {endItem} / {totalItems} {unit}
        </div>
      )}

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

      {!props.hidePageSize && (
        <div className={styles.pageSizeSelector}>
          <label>Số dòng:</label>
          <Dropdown
            ariaLabel="Số dòng mỗi trang"
            selectedKey={pageSize}
            options={dropdownOptions}
            onChange={(_, option) => option && onPageSizeChange(Number(option.key))}
            styles={DROPDOWN_STYLES}
          />
        </div>
      )}
    </div>
  );
};

export default PaginationControls;
