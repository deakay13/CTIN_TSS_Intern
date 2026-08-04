import { DefaultButton, DetailsList, MessageBar, MessageBarType, PrimaryButton, ProgressIndicator, SelectionMode } from "@fluentui/react";
import * as React from "react";
import type { IReportCustomerProjectMetrics } from "../../domain/models/ReportDetailModels";
import type { IReportCustomerProjectState } from "../../viewmodels/useReportCustomerProjectVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import styles from "./ReportPhase2.module.scss";

const dimensions = (values: readonly { readonly key: string; readonly count: number }[]): string => values.map((value) => `${value.key}: ${value.count}`).join(", ") || "N/A";
const rowLabel = (row: IReportCustomerProjectMetrics): string => {
  if (row.grain === "Customer") return `Khách hàng: ${row.customerCode ?? "N/A"}`;
  if (row.grain === "Project") return `Dự án: ${row.projectCode ?? "N/A"}`;
  return `${row.customerCode ?? "N/A"} / ${row.projectCode ?? "N/A"}`;
};

export const ReportCustomerProjectReport: React.FC<{ readonly state: IReportCustomerProjectState; readonly layoutMode: ReportPhase2LayoutMode; onDrilldown?(row: IReportCustomerProjectMetrics): void; onExport?(): void; onRetry(): void }> = ({ state, layoutMode, onDrilldown, onExport, onRetry }) => {
  if (state.kind === "loading") return <ProgressIndicator label="Đang tải báo cáo khách hàng và dự án" />;
  if (state.kind === "error") return <MessageBar actions={<DefaultButton className={styles.workloadAction} onClick={onRetry} text="Thử lại" />} messageBarType={MessageBarType.error}>Không thể tải báo cáo khách hàng và dự án.</MessageBar>;
  if (state.kind !== "ready") return <MessageBar>{state.kind === "empty" ? "Không có dữ liệu." : "Chưa tải dữ liệu."}</MessageBar>;
  const columns = [{ key: "customer", name: "Khách hàng", fieldName: "customerCode", minWidth: 90 }, { key: "project", name: "Dự án", fieldName: "projectCode", minWidth: 90 }, { key: "volume", name: "Số lượng", fieldName: "ticketVolume", minWidth: 60 }, { key: "met", name: "Đạt SLA", fieldName: "slaMetCount", minWidth: 70 }, { key: "breached", name: "Vi phạm SLA", fieldName: "slaBreachedCount", minWidth: 80 }, { key: "notConfigured", name: "Chưa cấu hình", fieldName: "slaNotConfiguredCount", minWidth: 100 }, { key: "response", name: "Phản hồi", minWidth: 75, onRender: (row: IReportCustomerProjectMetrics) => row.responseTimeMinutes === undefined ? "N/A" : row.responseTimeMinutes }, { key: "resolution", name: "Giải quyết", minWidth: 75, onRender: (row: IReportCustomerProjectMetrics) => row.resolutionTimeMinutes === undefined ? "N/A" : row.resolutionTimeMinutes }, { key: "ticketType", name: "Loại phiếu", minWidth: 90, onRender: (row: IReportCustomerProjectMetrics) => dimensions(row.topTicketTypes) }, { key: "rootCause", name: "Nguyên nhân gốc", minWidth: 110, onRender: (row: IReportCustomerProjectMetrics) => dimensions(row.topRootCauses) }, ...(onDrilldown ? [{ key: "drilldown", name: "Chi tiết", minWidth: 100, onRender: (row: IReportCustomerProjectMetrics) => <DefaultButton className={styles.workloadAction} onClick={() => onDrilldown(row)} text="Xem phiếu" ariaLabel={`Xem phiếu ${rowLabel(row)}`} /> }] : [])];
  if (layoutMode === "mobile") return <div>{onExport && <PrimaryButton className={styles.workloadAction} onClick={onExport} text="Xuất báo cáo" />}<ul className={styles.cardList}>{state.rows.map((row) => <li className={styles.card} data-report-row="customer-project-card" key={`${row.grain}:${row.customerCode ?? ""}:${row.projectCode ?? ""}`}><strong>{rowLabel(row)}</strong><span>Số lượng: {row.ticketVolume}; Đạt SLA: {row.slaMetCount}; Vi phạm SLA: {row.slaBreachedCount}; Chưa cấu hình: {row.slaNotConfiguredCount}</span><span>Thời gian phản hồi: {row.responseTimeMinutes === undefined ? "N/A" : row.responseTimeMinutes}; Thời gian giải quyết: {row.resolutionTimeMinutes === undefined ? "N/A" : row.resolutionTimeMinutes}</span><span>Loại phiếu: {dimensions(row.topTicketTypes)}; Nguyên nhân gốc: {dimensions(row.topRootCauses)}</span>{onDrilldown && <PrimaryButton className={styles.workloadAction} onClick={() => onDrilldown(row)} text="Xem phiếu" ariaLabel={`Xem phiếu ${rowLabel(row)}`} />}</li>)}</ul></div>;
  return <div className={styles.tableRegion}>{onExport && <PrimaryButton className={styles.workloadAction} onClick={onExport} text="Xuất báo cáo" />}<DetailsList ariaLabelForGrid="Chỉ số khách hàng và dự án" items={[...state.rows]} selectionMode={SelectionMode.none} columns={columns} /></div>;
};
export default ReportCustomerProjectReport;
