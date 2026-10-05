import { Shimmer, ShimmerElementType } from "@fluentui/react";
import * as React from "react";

import styles from "../../styles/ReportDashboardPage.module.scss";

export const ReportPhase2Skeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Đang tải dữ liệu chi tiết báo cáo..."
    data-report-phase2-skeleton
    role="status"
  >
    {[0, 1].map((card) => (
      <div className={styles.phase2SkeletonContainer} key={card}>
        <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 20, width: "45%" }]} />
        <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 1, width: "100%" }]} />
        {[0, 1, 2, 3, 4].map((row) => (
          <div className={styles.phase2SkeletonRow} key={row}>
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 16, width: "85%" }]} />
          </div>
        ))}
      </div>
    ))}
  </div>
);

export default ReportPhase2Skeleton;
