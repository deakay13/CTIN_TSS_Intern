import { DefaultButton, Icon, MessageBar, MessageBarType, PrimaryButton, ProgressIndicator, Spinner, SpinnerSize } from "@fluentui/react";
import * as React from "react";
import type { IReportSlaTimelineEventMetric, IReportSlaTimelineMetrics } from "../../domain/models/ReportDetailModels";
import type { IReportSlaTimelineState } from "../../viewmodels/useReportSlaTimelineVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "./ReportPhase2.module.scss";
import { ReportSlaTimelineChart } from "./charts/ReportSlaTimelineChart";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination } from "@core/ui/pagination";

const metricText = (metric: IReportSlaTimelineEventMetric): string => metric.availability === "unavailable"
  ? REPORT_UNAVAILABLE_DISPLAY
  : `${metric.eventCount} · ${metric.affectedTicketSlaCount} · ${metric.rate === null ? REPORT_UNAVAILABLE_DISPLAY : `${(metric.rate * 100).toFixed(1)}%`}`;

const severityText = (value: string): string => value === "Critical" ? "Nghiêm trọng" : value;

export const ReportSlaTimelineReport: React.FC<{ readonly state: IReportSlaTimelineState; readonly layoutMode: ReportPhase2LayoutMode; readonly isExporting?: boolean; onExport?(): void; onRetry(): void }> = ({ state, layoutMode, isExporting, onExport, onRetry }) => {
  const reportRows = state.kind === "ready" ? [...state.rows] : [];
  const pagination = usePagination(reportRows, 20, [state]);

  if (state.kind === "loading") return <ProgressIndicator label="Đang tải diễn biến SLA" />;
  if (state.kind === "error") return <MessageBar actions={<DefaultButton className={styles.workloadAction} onClick={onRetry} text="Thử lại" />} messageBarType={MessageBarType.error}>Không thể tải diễn biến SLA.</MessageBar>;
  if (state.kind !== "ready") return <MessageBar>{state.kind === "empty" ? "Không có dữ liệu." : "Chưa tải dữ liệu."}</MessageBar>;
  const columns: Column<IReportSlaTimelineMetrics>[] = [
    { id: "day", title: "Ngày", width: "100px", render: (row) => row.day },
    { id: "severity", title: "Mức độ", width: "100px", render: (row) => severityText(row.severityKey) },
    { id: "snapshot", title: "Bản chụp SLA", width: "140px", render: (row) => row.slaDefinitionKey },
    { id: "eligible", title: "SLA đủ điều kiện", width: "130px", render: (row) => row.eligibleTicketSlaCount },
    { id: "warn", title: "Cảnh báo", width: "140px", render: (row) => metricText(row.warning) },
    { id: "breach", title: "Vi phạm", width: "140px", render: (row) => metricText(row.breach) },
    { id: "pause", title: "Tạm dừng", width: "140px", render: (row) => metricText(row.pause) },
    { id: "resume", title: "Tiếp tục", width: "140px", render: (row) => metricText(row.resume) },
    { id: "escalation", title: "Chuyển cấp", width: "140px", render: (row) => metricText(row.escalation) },
  ];
  const renderExportButton = () => (
    <div className={styles.exportHeader}>
      <PrimaryButton
        className={styles.primaryExportButton}
        disabled={isExporting}
        onRenderIcon={() => (
          isExporting ? (
            <Spinner size={SpinnerSize.xSmall} className={styles.buttonSpinner} />
          ) : (
            <Icon iconName="Download" />
          )
        )}
        onClick={onExport}
        text={isExporting ? "Đang xuất..." : "Xuất báo cáo"}
      />
    </div>
  );
  if (layoutMode === "mobile") return <div>{onExport && renderExportButton()}<ReportSlaTimelineChart rows={state.rows} layoutMode={layoutMode} /><ul className={styles.cardList}>{pagination.paginatedItems.map((row) => <li className={styles.card} data-report-row="sla-timeline-card" key={`${row.day}:${row.severityKey}:${row.slaDefinitionKey}`}><strong>{row.day} · {severityText(row.severityKey)}</strong><span>{row.slaDefinitionKey}; SLA đủ điều kiện: {row.eligibleTicketSlaCount}</span><span>Cảnh báo: {metricText(row.warning)}; Vi phạm: {metricText(row.breach)}; Tạm dừng: {metricText(row.pause)}; Tiếp tục: {metricText(row.resume)}; Chuyển cấp: {metricText(row.escalation)}</span></li>)}</ul><PaginationControls {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" /></div>;
  return <div className={styles.tableRegion} role="region" aria-label="Chỉ số diễn biến SLA">{onExport && renderExportButton()}<ReportSlaTimelineChart rows={state.rows} layoutMode={layoutMode} /><DataTable columns={columns} items={pagination.paginatedItems} scrollMode="page" /><PaginationControls {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" /></div>;
};
export default ReportSlaTimelineReport;
