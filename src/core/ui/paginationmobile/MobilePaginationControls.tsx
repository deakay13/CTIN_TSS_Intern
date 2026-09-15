import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "./MobilePaginationControls.module.scss";

export interface IMobilePaginationControlsProps {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  className?: string;
}

export const MobilePaginationControls: React.FC<IMobilePaginationControlsProps> = ({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  pageSizeOptions = [5, 10, 20, 50, 100],
  onPageChange,
  onPageSizeChange,
  className,
}) => {
  const [pageSizeMenuOpen, setPageSizeMenuOpen] = React.useState(false);
  const pageSizeMenuRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (!pageSizeMenuRef.current) return;
      if (!pageSizeMenuRef.current.contains(event.target as Node)) {
        setPageSizeMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPageSizeMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  if (totalItems === 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const canGoPrevious = currentPage > 1;
  const canGoNext = currentPage < totalPages;
  const showNavigation = totalPages > 1;

  return (
    <div className={[styles.mobilePagination, className].filter(Boolean).join(" ")}>
      <div className={styles.summaryRow}>
        <span className={styles.summaryText}>
          {startItem}-{endItem}/{totalItems} mục
        </span>

        <div className={styles.pageSizeWrap} ref={pageSizeMenuRef}>
          <button
            type="button"
            className={styles.pageSizeTrigger}
            onClick={() => setPageSizeMenuOpen((prev) => !prev)}
            aria-label="Chọn số dòng mỗi trang"
            aria-haspopup="listbox"
            aria-expanded={pageSizeMenuOpen}
          >
            <span>{pageSize} / trang</span>
            <Icon
              iconName={pageSizeMenuOpen ? "ChevronUp" : "ChevronDown"}
              className={styles.pageSizeTriggerIcon}
            />
          </button>

          {pageSizeMenuOpen && (
            <div className={styles.pageSizeMenu} role="listbox" aria-label="Số dòng mỗi trang">
              {Array.from(new Set([...pageSizeOptions, pageSize])).sort((a, b) => a - b).map((size) => (
                <button
                  key={size}
                  type="button"
                  className={[
                    styles.pageSizeOption,
                    size === pageSize ? styles.pageSizeOptionActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => {
                    onPageSizeChange(size);
                    setPageSizeMenuOpen(false);
                  }}
                  role="option"
                  aria-selected={size === pageSize}
                >
                  {size === pageSize && (
                    <Icon iconName="Accept" className={styles.pageSizeOptionIcon} />
                  )}
                  <span>
                    {size} / trang
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {showNavigation && (
        <div className={styles.navRow}>
          <button
            type="button"
            className={styles.navButton}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={!canGoPrevious}
            aria-label="Trang trước"
            title="Trang trước"
          >
            <Icon iconName="ChevronLeft" />
          </button>

          <div className={styles.pageBadge}>
            <span className={styles.pageCaption}>{currentPage}</span>
            <span className={styles.pageDivider}>/</span>
            <span className={styles.pageValue}>{totalPages}</span>
          </div>

          <button
            type="button"
            className={styles.navButton}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={!canGoNext}
            aria-label="Trang sau"
            title="Trang sau"
          >
            <Icon iconName="ChevronRight" />
          </button>
        </div>
      )}
    </div>
  );
};

export default MobilePaginationControls;
