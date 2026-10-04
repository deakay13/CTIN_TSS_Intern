import { EmptyState } from "@core";
import { DefaultButton } from "@fluentui/react";
import * as React from "react";

import styles from "../styles/ReportDashboardPage.module.scss";

export interface IReportEmptyStateProps {
  readonly onRetry?: () => void;
}

export const ReportEmptyState: React.FC<IReportEmptyStateProps> = ({ onRetry }) => {
  return (
    <div data-report-empty-state="true">
      <EmptyState
        iconName="AreaChart"
        title="Chưa có kết quả báo cáo cho bộ lọc này."
        description="Chưa có kết quả báo cáo cho bộ lọc này. Hãy tính lại để tạo số liệu."
        action={
          <DefaultButton
            className={styles.retryAction}
            iconProps={{ iconName: "Refresh" }}
            onClick={onRetry}
            text="Thử lại"
          />
        }
      />
    </div>
  );
};

export default ReportEmptyState;
