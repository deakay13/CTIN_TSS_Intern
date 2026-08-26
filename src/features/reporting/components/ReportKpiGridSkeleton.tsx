import { Shimmer, ShimmerElementType } from "@fluentui/react";
import * as React from "react";

import styles from "../styles/ReportDashboardPage.module.scss";

export interface IReportKpiGridSkeletonProps {
  readonly cardCount?: number;
}

export const ReportKpiGridSkeleton: React.FC<IReportKpiGridSkeletonProps> = ({
  cardCount = 5,
}) => {
  const cards = Array.from({ length: cardCount });

  return (
    <div
      aria-busy="true"
      aria-label="Đang tải số liệu KPI báo cáo..."
      className={styles.kpiSkeletonGrid}
      role="status"
    >
      {cards.map((_, index) => (
        <div className={styles.kpiSkeletonCard} key={`kpi-skeleton-${index}`}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.line, height: 14, width: "60%" },
            ]}
          />
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.line, height: 28, width: "40%" },
            ]}
          />
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.line, height: 12, width: "80%" },
            ]}
          />
        </div>
      ))}
    </div>
  );
};

export default ReportKpiGridSkeleton;
