import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  ProgressIndicator,
  Spinner,
  SpinnerSize,
} from "@fluentui/react";
import * as React from "react";

import type { IReportWorkloadRow } from "../../domain/models/ReportDetailModels";
import type { IReportWorkloadState } from "../../viewmodels/useReportWorkloadVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "./ReportPhase2.module.scss";
import { ReportWorkloadChart } from "./charts/ReportWorkloadChart";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination, type IPaginationResult } from "@core/ui/pagination";

export interface IReportWorkloadReportProps {
  readonly state: IReportWorkloadState;
  readonly layoutMode: ReportPhase2LayoutMode;
  readonly isExporting?: boolean;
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
  const columns: Column<IReportWorkloadRow>[] = [
    { id: "group", title: "Nhóm", width: "120px", render: (row) => row.groupLabel },
    { id: "assigned", title: "Đã phân công", width: "80px", render: (row) => row.assigned },
    { id: "inProgress", title: "Đang xử lý", width: "90px", render: (row) => row.inProgress },
    { id: "waiting", title: "Đang chờ", width: "80px", render: (row) => row.waiting },
    { id: "overdue", title: "Quá hạn", width: "80px", render: (row) => count(row.overdue) },
    { id: "closed", title: "Đã đóng", width: "80px", render: (row) => row.closed },
    { id: "duration", title: "Thời lượng nhật ký công việc", width: "170px", render: duration },
    ...(onOpenEngineer ? [{
      id: "drilldown", title: "Chi tiết", width: "110px", render: (row: IReportWorkloadRow) => row.groupKind === "Engineer"
        ? <DefaultButton className={styles.workloadAction} onClick={() => onOpenEngineer(row)} text="Xem phiếu" />
        : null,
    } as Column<IReportWorkloadRow>] : []),
  ];
  return <div className={styles.tableRegion} role="region" aria-label="Báo cáo khối lượng công việc">
    <DataTable columns={columns} items={[...rows]} scrollMode="page" />
  </div>;
};



export const ReportWorkloadReport: React.FC<IReportWorkloadReportProps> = ({
  state,
  layoutMode,
  isExporting,
  onExport,
  onOpenEngineer,
  onRetry,
}) => {
  const reportRows = state.kind === "ready" ? state.rows : [];
  const teams = reportRows.filter((row) => row.groupKind === "SupportTeam");
  const engineers = reportRows.filter((row) => row.groupKind === "Engineer");
  const teamPagination = usePagination(teams, 20, [state]);
  const engineerPagination = usePagination(engineers, 20, [state]);

  if (state.kind !== "ready") {
    if (state.kind === "idle") return <MessageBar role="status">Chưa tải khối lượng công việc.</MessageBar>;
    if (state.kind === "loading") return <ProgressIndicator aria-label="Đang tải khối lượng công việc" label="Đang tải khối lượng công việc" />;
    if (state.kind === "empty") return <MessageBar role="status">Không có dữ liệu khối lượng công việc.</MessageBar>;
    return <MessageBar actions={<DefaultButton onClick={onRetry} text="Thử lại" />} messageBarType={MessageBarType.error} role="alert">Không thể tải khối lượng công việc. Vui lòng thử lại.</MessageBar>;
  }

  const renderRows = (rows: readonly IReportWorkloadRow[], pagination: IPaginationResult<IReportWorkloadRow>) => {
    if (rows.length === 0) return <p>Không có nhóm phù hợp.</p>;
    return layoutMode === "mobile"
      ? <><ul className={styles.cardList}>{pagination.paginatedItems.map((row) => <WorkloadCard key={`${row.groupKind}:${row.groupKey}`} row={row} onOpenEngineer={onOpenEngineer} />)}</ul><PaginationControls {...pagination} totalItems={rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="nhóm" /></>
      : <><WorkloadTable rows={pagination.paginatedItems} onOpenEngineer={onOpenEngineer} /><PaginationControls {...pagination} totalItems={rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="nhóm" /></>;
  };

  return <div data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}>
    <div className={styles.exportHeader}>
      {onExport && <PrimaryButton
        aria-label="Xuất báo cáo khối lượng công việc"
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
        text={isExporting ? "Đang xuất..." : "Xuất khối lượng công việc"}
      />}
    </div>
    <section aria-labelledby="report-workload-teams"><h3 id="report-workload-teams">Đội hỗ trợ</h3>{renderRows(teams, teamPagination)}</section>
    <section aria-labelledby="report-workload-engineers"><h3 id="report-workload-engineers">Kỹ sư</h3><ReportWorkloadChart rows={engineers} />{renderRows(engineers, engineerPagination)}</section>
  </div>;
};

export default ReportWorkloadReport;
