import {
  DefaultButton,
  DetailsList,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  ProgressIndicator,
  SelectionMode,
} from "@fluentui/react";
import * as React from "react";

import type { IReportWorkloadRow } from "../../domain/models/ReportDetailModels";
import type { IReportWorkloadState } from "../../viewmodels/useReportWorkloadVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "./ReportPhase2.module.scss";

export interface IReportWorkloadReportProps {
  readonly state: IReportWorkloadState;
  readonly layoutMode: ReportPhase2LayoutMode;
  onExport?(): void;
  onOpenEngineer?(row: IReportWorkloadRow): void;
  onRetry(): void;
}

const count = (value: IReportWorkloadRow["overdue"]): string => value.kind === "count"
  ? String(value.value)
  : REPORT_UNAVAILABLE_DISPLAY;

const duration = (row: IReportWorkloadRow): string => row.worklogDuration.kind === "minutes"
  ? `${row.worklogDuration.value} phút`
  : REPORT_UNAVAILABLE_DISPLAY;

const WorkloadCard: React.FC<{ readonly row: IReportWorkloadRow; readonly onOpenEngineer?: (row: IReportWorkloadRow) => void }> = ({ row, onOpenEngineer }) => (
  <li className={styles.card} data-report-row="workload-card">
    <strong className={styles.cardTitle}>{row.groupLabel}</strong>
    <dl className={styles.fieldGrid}>
      <div><dt>Đã phân công</dt><dd>{row.assigned}</dd></div>
      <div><dt>Đang xử lý</dt><dd>{row.inProgress}</dd></div>
      <div><dt>Đang chờ</dt><dd>{row.waiting}</dd></div>
      <div><dt>Quá hạn</dt><dd>{count(row.overdue)}</dd></div>
      <div><dt>Đã đóng</dt><dd>{row.closed}</dd></div>
      <div><dt>Thời lượng nhật ký công việc</dt><dd>{duration(row)}</dd></div>
    </dl>
    {row.groupKind === "Engineer" && onOpenEngineer && <PrimaryButton className={styles.workloadAction} onClick={() => onOpenEngineer(row)} text="Xem phiếu" />}
  </li>
);

const WorkloadTable: React.FC<{ readonly rows: readonly IReportWorkloadRow[]; readonly onOpenEngineer?: (row: IReportWorkloadRow) => void }> = ({ rows, onOpenEngineer }) => {
  const columns = [
    { key: "group", name: "Nhóm", fieldName: "groupLabel", minWidth: 120, isResizable: true },
    { key: "assigned", name: "Đã phân công", fieldName: "assigned", minWidth: 70 },
    { key: "inProgress", name: "Đang xử lý", fieldName: "inProgress", minWidth: 90 },
    { key: "waiting", name: "Đang chờ", fieldName: "waiting", minWidth: 70 },
    { key: "overdue", name: "Quá hạn", minWidth: 70, onRender: (row: IReportWorkloadRow) => count(row.overdue) },
    { key: "closed", name: "Đã đóng", fieldName: "closed", minWidth: 70 },
    { key: "duration", name: "Thời lượng nhật ký công việc", minWidth: 150, onRender: duration },
    ...(onOpenEngineer ? [{
      key: "drilldown", name: "Chi tiết", minWidth: 95,
      onRender: (row: IReportWorkloadRow) => row.groupKind === "Engineer"
        ? <DefaultButton className={styles.workloadAction} onClick={() => onOpenEngineer(row)} text="Xem phiếu" />
        : null,
    }] : []),
  ];
  return <div className={styles.tableRegion} role="region" aria-label="Báo cáo khối lượng công việc">
    <DetailsList columns={columns} items={[...rows]} selectionMode={SelectionMode.none} />
  </div>;
};

export const ReportWorkloadReport: React.FC<IReportWorkloadReportProps> = ({
  state,
  layoutMode,
  onExport,
  onOpenEngineer,
  onRetry,
}) => {
  if (state.kind !== "ready") {
    if (state.kind === "idle") return <MessageBar role="status">Chưa tải khối lượng công việc.</MessageBar>;
    if (state.kind === "loading") return <ProgressIndicator aria-label="Đang tải khối lượng công việc" label="Đang tải khối lượng công việc" />;
    if (state.kind === "empty") return <MessageBar role="status">Không có dữ liệu khối lượng công việc.</MessageBar>;
    return <MessageBar actions={<DefaultButton onClick={onRetry} text="Thử lại" />} messageBarType={MessageBarType.error} role="alert">Không thể tải khối lượng công việc. Vui lòng thử lại.</MessageBar>;
  }

  const teams = state.rows.filter((row) => row.groupKind === "SupportTeam");
  const engineers = state.rows.filter((row) => row.groupKind === "Engineer");

  console.log(
    "[REP_WORKLOAD_REPORT_RENDER]",
    JSON.stringify(
      {
        totalRows: state.rows.length,
        teamsCount: teams.length,
        teams,
        engineersCount: engineers.length,
        engineers,
      },
      null,
      2
    )
  );
  const renderRows = (rows: readonly IReportWorkloadRow[]) => {
    if (rows.length === 0) return <p>Không có nhóm phù hợp.</p>;
    return layoutMode === "mobile"
      ? <ul className={styles.cardList}>{rows.map((row) => <WorkloadCard key={`${row.groupKind}:${row.groupKey}`} row={row} onOpenEngineer={onOpenEngineer} />)}</ul>
      : <WorkloadTable rows={rows} onOpenEngineer={onOpenEngineer} />;
  };

  return <div data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}>
    <div className={styles.actions}>
      {onExport && <DefaultButton
        aria-label="Xuất báo cáo khối lượng công việc"
        className={styles.actionButton}
        iconProps={{ iconName: "Download" }}
        onClick={onExport}
        text="Xuất khối lượng công việc"
      />}
    </div>
    <section aria-labelledby="report-workload-teams"><h3 id="report-workload-teams">Đội hỗ trợ</h3>{renderRows(teams)}</section>
    <section aria-labelledby="report-workload-engineers"><h3 id="report-workload-engineers">Kỹ sư</h3>{renderRows(engineers)}</section>
  </div>;
};

export default ReportWorkloadReport;
