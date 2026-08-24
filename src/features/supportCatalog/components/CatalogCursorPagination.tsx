import * as React from "react";
import { PaginationControls } from "@core/ui/pagination";

export interface ICatalogCursorPaginationProps {
  readonly currentPage: number;
  readonly pageSize: number;
  readonly itemCount: number;
  readonly trueTotalCount?: number;
  readonly unit?: string;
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
  trueTotalCount,
  unit = "bản ghi",
  isLoading,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
  onPageSizeChange,
}) => {
  if (itemCount === 0 && !isLoading) return null;

  const totalItems = canNext
    ? currentPage * pageSize + 1
    : (currentPage - 1) * pageSize + itemCount;

  return (
    <PaginationControls
      mode="cursor"
      currentPage={currentPage}
      pageSize={pageSize}
      totalItems={trueTotalCount !== undefined ? trueTotalCount : totalItems}
      pageItemCount={itemCount}
      canPrevious={canPrevious && !isLoading}
      canNext={canNext && !isLoading}
      onPrevious={() => { void onPrevious(); }}
      onNext={() => { void onNext(); }}
      onPageSizeChange={(size) => { void onPageSizeChange(size); }}
      unit={unit}
    />
  );
};
