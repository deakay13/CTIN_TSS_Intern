import { MessageBar, MessageBarType } from "@fluentui/react";
import * as React from "react";

import type { IReportDataQuality } from "../domain/models/ReportDataQuality";

export interface IReportDataQualityNoticeProps {
  readonly dataQuality?: IReportDataQuality;
  readonly compact?: boolean;
}

export const ReportDataQualityNotice: React.FC<IReportDataQualityNoticeProps> = ({
  dataQuality,
  compact = false,
}) => {
  if (!dataQuality || dataQuality.status !== "partial") return null;

  if (dataQuality.severity === "significant") {
    return (
      <MessageBar
        data-report-quality="partial"
        data-quality-severity="significant"
        isMultiline={!compact}
        messageBarType={MessageBarType.warning}
        role="status"
      >
        Cảnh báo chất lượng dữ liệu: Đã loại trừ {dataQuality.excludedTicketCount} phiếu không hợp lệ ({dataQuality.excludedRatioPercent}%). Số liệu đang được tổng hợp trên {dataQuality.validTicketCount} phiếu hợp lệ còn lại. Vui lòng kiểm tra lại dữ liệu nguồn trên danh sách phiếu.
      </MessageBar>
    );
  }

  return (
    <MessageBar
      data-report-quality="partial"
      data-quality-severity="moderate"
      isMultiline={!compact}
      messageBarType={MessageBarType.warning}
      role="status"
    >
      Báo cáo đang hiển thị dữ liệu một phần. Đã loại {dataQuality.excludedTicketCount} phiếu có dữ liệu không hợp lệ.
    </MessageBar>
  );
};

export default ReportDataQualityNotice;
