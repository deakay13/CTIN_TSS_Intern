import { Shimmer, ShimmerElementType } from "@fluentui/react";
import * as React from "react";

import styles from "../../styles/ReportDashboardPage.module.scss";

export const ReportPhase2Skeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Đang tải dữ liệu chi tiết báo cáo..."
    className={styles.phase2SkeletonContainer}
    role="status"
  >
    <div className={styles.phase2SkeletonRow}>
      <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 24, width: "20%" }]} />
      <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 24, width: "20%" }]} />
      <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 24, width: "20%" }]} />
    </div>
    <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 1, width: "100%" }]} />
    <div className={styles.phase2SkeletonRow}>
      <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 18, width: "100%" }]} />
    </div>
    <div className={styles.phase2SkeletonRow}>
      <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 18, width: "100%" }]} />
    </div>
    <div className={styles.phase2SkeletonRow}>
      <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 18, width: "100%" }]} />
    </div>
  </div>
);

export default ReportPhase2Skeleton;
