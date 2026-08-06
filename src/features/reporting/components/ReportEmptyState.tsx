import { Icon } from "@fluentui/react";
import * as React from "react";
import styles from "./ReportEmptyState.module.scss";

export interface IReportEmptyStateProps {}

export const ReportEmptyState: React.FC<IReportEmptyStateProps> = () => {
  return (
    <div className={styles.emptyStateContainer} data-report-empty-state="true">
      <Icon iconName="AreaChart" className={styles.emptyIcon} aria-hidden="true" />
      <h3 className={styles.emptyTitle}>Chưa có dữ liệu báo cáo cho kỳ này</h3>
      <p className={styles.emptyDescription}>
        Số liệu chưa được tổng hợp cho bộ lọc hiện tại. Vui lòng bấm tính toán để hệ thống tổng hợp báo cáo từ dữ liệu thô.
      </p>
    </div>
  );
};

export default ReportEmptyState;
