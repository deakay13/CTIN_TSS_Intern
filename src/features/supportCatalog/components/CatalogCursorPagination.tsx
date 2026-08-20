import * as React from "react";

import ActionButton from "@core/ui/buttons/ActionButton";

export interface ICatalogCursorPaginationProps {
  readonly currentPage: number;
  readonly pageSize: number;
  readonly itemCount: number;
  readonly unit: string;
  readonly isLoading: boolean;
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  onPrevious(): Promise<void>;
  onNext(): Promise<void>;
  onPageSizeChange(pageSize: number): Promise<void>;
}

export const CatalogCursorPagination: React.FC<ICatalogCursorPaginationProps> = ({
  currentPage,
  pageSize,
  itemCount,
  unit,
  isLoading,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
  onPageSizeChange,
}) => {
  if (itemCount === 0 && !isLoading) return null;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        marginTop: "16px",
      }}
    >
      <div aria-live="polite" style={{ color: "#605e5c", fontSize: "13px" }}>
        Trang {currentPage} · Hiển thị {itemCount} {unit}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
        <ActionButton
          variant="icon"
          iconName="ChevronLeft"
          label="Trang trước"
          title="Trang trước"
          aria-label="Trang trước"
          disabled={!canPrevious}
          loading={isLoading}
          onClick={onPrevious}
        />
        <span aria-live="polite" style={{ color: "#323130", fontSize: "13px", fontWeight: 600 }}>
          Trang {currentPage}
        </span>
        <ActionButton
          variant="icon"
          iconName="ChevronRight"
          label="Trang sau"
          title="Trang sau"
          aria-label="Trang sau"
          disabled={!canNext}
          loading={isLoading}
          onClick={onNext}
        />
        <label style={{ color: "#605e5c", fontSize: "13px" }}>
          Số dòng: {" "}
          <select
            aria-label="Số dòng mỗi trang"
            disabled={isLoading}
            value={pageSize}
            onChange={(event) => { void onPageSizeChange(Number(event.target.value)); }}
            style={{
              minHeight: "32px",
              border: "1px solid #cbd5e1",
              borderRadius: "6px",
              color: "#323130",
              background: "#fff",
              padding: "0 8px",
            }}
          >
            {[5, 10, 20, 50, 100].map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
};
