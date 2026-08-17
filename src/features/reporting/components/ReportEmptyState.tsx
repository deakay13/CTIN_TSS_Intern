import { EmptyState } from "@core";
import * as React from "react";

export interface IReportEmptyStateProps {}

export const ReportEmptyState: React.FC<IReportEmptyStateProps> = () => {
  return (
    <div data-report-empty-state="true">
      <EmptyState
        iconName="AreaChart"
        title="Chưa có dữ liệu báo cáo cho kỳ này"
        description="Số liệu chưa được tổng hợp cho bộ lọc hiện tại. Vui lòng bấm tính toán để hệ thống tổng hợp báo cáo từ dữ liệu thô."
      />
    </div>
  );
};

export default ReportEmptyState;
