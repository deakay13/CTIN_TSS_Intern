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
  return (
    <MessageBar
      data-report-quality="partial"
      isMultiline={!compact}
      messageBarType={MessageBarType.warning}
      role="status"
    >
      Báo cáo đang hiển thị dữ liệu một phần. Đã loại {dataQuality.excludedTicketCount} phiếu có dữ liệu không hợp lệ.
    </MessageBar>
  );
};

export default ReportDataQualityNotice;
