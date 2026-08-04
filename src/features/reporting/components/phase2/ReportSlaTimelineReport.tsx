import { DefaultButton, DetailsList, MessageBar, MessageBarType, PrimaryButton, ProgressIndicator, SelectionMode } from "@fluentui/react";
import * as React from "react";
import type { IReportSlaTimelineMetrics } from "../../domain/models/ReportDetailModels";
import type { IReportSlaTimelineState } from "../../viewmodels/useReportSlaTimelineVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import styles from "./ReportPhase2.module.scss";

export const ReportSlaTimelineReport: React.FC<{ readonly state: IReportSlaTimelineState; readonly layoutMode: ReportPhase2LayoutMode; onExport?(): void; onRetry(): void }> = ({ state, layoutMode, onExport, onRetry }) => {
  if (state.kind === "loading") return <ProgressIndicator label="Đang tải diễn biến SLA" />;
  if (state.kind === "error") return <MessageBar actions={<DefaultButton className={styles.workloadAction} onClick={onRetry} text="Thử lại" />} messageBarType={MessageBarType.error}>Không thể tải diễn biến SLA.</MessageBar>;
  if (state.kind !== "ready") return <MessageBar>{state.kind === "empty" ? "Không có dữ liệu." : "Chưa tải dữ liệu."}</MessageBar>;
  const columns = [{ key: "severity", name: "Mức độ", fieldName: "severityKey", minWidth: 90, onRender: (row: IReportSlaTimelineMetrics) => row.severityKey === "Critical" ? "Nghiêm trọng" : row.severityKey }, { key: "snapshot", name: "Bản chụp SLA", fieldName: "slaDefinitionKey", minWidth: 120 }, { key: "tickets", name: "Phiếu", fieldName: "ticketCount", minWidth: 55 }, { key: "warn", name: "Cảnh báo", fieldName: "warningCount", minWidth: 70 }, { key: "breach", name: "Vi phạm", fieldName: "breachCount", minWidth: 60 }, { key: "pause", name: "Tạm dừng", fieldName: "pauseCount", minWidth: 70 }, { key: "resume", name: "Tiếp tục", fieldName: "resumeCount", minWidth: 60 }, { key: "escalation", name: "Chuyển cấp", fieldName: "escalationCount", minWidth: 75 }];
  if (layoutMode === "mobile") return <div>{onExport && <PrimaryButton className={styles.workloadAction} onClick={onExport} text="Xuất báo cáo" />}<ul className={styles.cardList}>{state.rows.map((row) => <li className={styles.card} data-report-row="sla-timeline-card" key={`${row.severityKey}:${row.slaDefinitionKey}`}><strong>{row.severityKey === "Critical" ? "Nghiêm trọng" : row.severityKey}</strong><span>{row.slaDefinitionKey}</span><span>Phiếu: {row.ticketCount}; Cảnh báo: {row.warningCount}; Vi phạm: {row.breachCount}; Tạm dừng: {row.pauseCount}; Tiếp tục: {row.resumeCount}; Chuyển cấp: {row.escalationCount}</span></li>)}</ul></div>;
  return <div className={styles.tableRegion}>{onExport && <PrimaryButton className={styles.workloadAction} onClick={onExport} text="Xuất báo cáo" />}<DetailsList ariaLabelForGrid="Chỉ số diễn biến SLA" items={[...state.rows]} selectionMode={SelectionMode.none} columns={columns} /></div>;
};
export default ReportSlaTimelineReport;
