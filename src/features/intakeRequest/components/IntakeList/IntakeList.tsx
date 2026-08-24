import * as React from "react";
import { ErrorState } from "@core/ui/ErrorState/ErrorState";
import ListEmptyState from "@core/ui/list/ListEmptyState";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { IntakeCardItem } from "./IntakeTable";
import { IntakeListSkeleton } from "./IntakeListSkeleton";
import styles from "./IntakeList.module.scss";

export interface IIntakeListProps {
  isLoading: boolean;
  error?: string;
  items: readonly IIntakeRequest[];
  isMobile?: boolean;
  onOpenDetail(item: IIntakeRequest): void;
  onAcknowledge?(id: number): void;
}

export const IntakeList: React.FC<IIntakeListProps> = ({
  isLoading,
  error,
  items,
  isMobile,
  onOpenDetail,
}) => {
  if (isLoading) return <IntakeListSkeleton isMobile={isMobile} />;
  if (error) return <ErrorState message={error} />;
  if (items.length === 0) return <ListEmptyState description="Chưa ghi nhận yêu cầu hỗ trợ nào phù hợp với bộ lọc." />;

  return (
    <div className={styles.container}>
      <div className={`${styles.listGrid} ${isMobile ? styles.mobileGrid : ""}`}>
        {items.map((item) => (
          <IntakeCardItem key={item.id} item={item} onOpenDetail={onOpenDetail} />
        ))}
      </div>
    </div>
  );
};

