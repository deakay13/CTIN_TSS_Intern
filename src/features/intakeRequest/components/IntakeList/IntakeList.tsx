import * as React from "react";
import { ErrorState } from "@core/ui/ErrorState/ErrorState";
import ListEmptyState from "@core/ui/list/ListEmptyState";
import Pager from "@core/ui/pager/Pager";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { IntakeCardItem } from "./IntakeTable";
import { IntakeListSkeleton } from "./IntakeListSkeleton";
import styles from "./IntakeList.module.scss";

export interface IIntakeListProps {
  isLoading: boolean;
  error?: string;
  items: readonly IIntakeRequest[];
  currentPage: number;
  totalPages: number;
  onPageChange(page: number): void;
  isMobile?: boolean;
  onOpenDetail(item: IIntakeRequest): void;
  selectable?: boolean;
  selectedIds?: ReadonlySet<number>;
  onSelectionChange?(item: IIntakeRequest, selected: boolean): void;
}

export const IntakeList: React.FC<IIntakeListProps> = ({
  isLoading,
  error,
  items,
  currentPage,
  totalPages,
  onPageChange,
  isMobile,
  onOpenDetail,
  selectable,
  selectedIds,
  onSelectionChange,
}) => {
  if (isLoading) return <IntakeListSkeleton isMobile={isMobile} />;
  if (error) return <ErrorState message={error} />;
  if (items.length === 0) return <ListEmptyState description="Chưa ghi nhận yêu cầu hỗ trợ nào phù hợp với bộ lọc." />;

  return (
    <div className={styles.container}>
      <div className={`${styles.listGrid} ${isMobile ? styles.mobileGrid : ""}`}>
        {items.map((item) => (
          <IntakeCardItem
            key={item.id}
            item={item}
            onOpenDetail={onOpenDetail}
            selectable={selectable}
            selected={selectedIds?.has(item.id)}
            onSelectionChange={onSelectionChange}
          />
        ))}
      </div>
      <Pager
        className={styles.paginationFooter}
        currentPage={currentPage}
        totalPages={totalPages}
        onPrevious={() => onPageChange(Math.max(1, currentPage - 1))}
        onNext={() => onPageChange(Math.min(totalPages, currentPage + 1))}
        labelBuilder={(page, pages) => `Trang ${page} / ${pages}`}
      />
    </div>
  );
};

