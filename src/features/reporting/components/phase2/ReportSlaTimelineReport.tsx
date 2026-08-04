import { DefaultButton, DetailsList, MessageBar, MessageBarType, PrimaryButton, ProgressIndicator, SelectionMode } from "@fluentui/react";
import * as React from "react";
import type { IReportSlaTimelineEventMetric, IReportSlaTimelineMetrics } from "../../domain/models/ReportDetailModels";
import type { IReportSlaTimelineState } from "../../viewmodels/useReportSlaTimelineVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "./ReportPhase2.module.scss";

const metricText = (metric: IReportSlaTimelineEventMetric): string => metric.availability === "unavailable"
  ? REPORT_UNAVAILABLE_DISPLAY
  : `${metric.eventCount} · ${metric.affectedTicketSlaCount} · ${metric.rate === null ? REPORT_UNAVAILABLE_DISPLAY : `${(metric.rate * 100).toFixed(1)}%`}`;

const severityText = (value: string): string => value === "Critical" ? "Nghiêm trọng" : value;

export const ReportSlaTimelineReport: React.FC<{ readonly state: IReportSlaTimelineState; readonly layoutMode: ReportPhase2LayoutMode; onExport?(): void; onRetry(): void }> = ({ state, layoutMode, onExport, onRetry }) => {
  if (state.kind === "loading") return <ProgressIndicator label="Đang tải diễn biến SLA" />;
  if (state.kind === "error") return <MessageBar actions={<DefaultButton className={styles.workloadAction} onClick={onRetry} text="Thử lại" />} messageBarType={MessageBarType.error}>Không thể tải diễn biến SLA.</MessageBar>;
  if (state.kind !== "ready") return <MessageBar>{state.kind === "empty" ? "Không có dữ liệu." : "Chưa tải dữ liệu."}</MessageBar>;
  const columns = [
    { key: "day", name: "Ngày", fieldName: "day", minWidth: 92 },
    { key: "severity", name: "Mức độ", fieldName: "severityKey", minWidth: 90, onRender: (row: IReportSlaTimelineMetrics) => severityText(row.severityKey) },
    { key: "snapshot", name: "Bản chụp SLA", fieldName: "slaDefinitionKey", minWidth: 130 },
    { key: "eligible", name: "SLA đủ điều kiện", fieldName: "eligibleTicketSlaCount", minWidth: 90 },
    { key: "warn", name: "Cảnh báo", minWidth: 135, onRender: (row: IReportSlaTimelineMetrics) => metricText(row.warning) },
    { key: "breach", name: "Vi phạm", minWidth: 135, onRender: (row: IReportSlaTimelineMetrics) => metricText(row.breach) },
    { key: "pause", name: "Tạm dừng", minWidth: 135, onRender: (row: IReportSlaTimelineMetrics) => metricText(row.pause) },
    { key: "resume", name: "Tiếp tục", minWidth: 135, onRender: (row: IReportSlaTimelineMetrics) => metricText(row.resume) },
    { key: "escalation", name: "Chuyển cấp", minWidth: 135, onRender: (row: IReportSlaTimelineMetrics) => metricText(row.escalation) },
  ];
  if (layoutMode === "mobile") return <div>{onExport && <PrimaryButton className={styles.workloadAction} onClick={onExport} text="Xuất báo cáo" />}<ul className={styles.cardList}>{state.rows.map((row) => <li className={styles.card} data-report-row="sla-timeline-card" key={`${row.day}:${row.severityKey}:${row.slaDefinitionKey}`}><strong>{row.day} · {severityText(row.severityKey)}</strong><span>{row.slaDefinitionKey}; SLA đủ điều kiện: {row.eligibleTicketSlaCount}</span><span>Cảnh báo: {metricText(row.warning)}; Vi phạm: {metricText(row.breach)}; Tạm dừng: {metricText(row.pause)}; Tiếp tục: {metricText(row.resume)}; Chuyển cấp: {metricText(row.escalation)}</span></li>)}</ul></div>;
  return <div className={styles.tableRegion}>{onExport && <PrimaryButton className={styles.workloadAction} onClick={onExport} text="Xuất báo cáo" />}<DetailsList ariaLabelForGrid="Chỉ số diễn biến SLA" items={[...state.rows]} selectionMode={SelectionMode.none} columns={columns} /></div>;
};
export default ReportSlaTimelineReport;
