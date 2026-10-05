import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  ProgressIndicator,
} from "@fluentui/react";
import * as React from "react";

import type { IReportWorkloadRow } from "../../domain/models/ReportDetailModels";
import type { IReportWorkloadState } from "../../viewmodels/useReportWorkloadVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "../../styles/ReportPhase2.module.scss";
import { ReportWorkloadChart } from "./charts/ReportWorkloadChart";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { usePagination, type IPaginationResult } from "@core/ui/pagination";
import { CompactPagination } from "../CompactPagination";
import ReportDataQualityNotice from "../ReportDataQualityNotice";
import { EmptyState, ViewButton } from "@core/ui";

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

const WorkloadCard: React.FC<{ readonly row: IReportWorkloadRow; readonly onOpenEngineer?: (row: IReportWorkloadRow) => void }> = ({ row, onOpenEngineer }) => {
  const isEngineer = row.groupKind === "Engineer";
  const overdueVal = row.overdue.kind === "count" ? row.overdue.value : 0;
  const isOverdueUnavailable = row.overdue.kind !== "count";

  return (
    <li className={styles.card} data-report-row="workload-card">
      <div className={styles.cardHeader}>
        <div className={styles.cardHeaderLeft}>
          <div className={styles.cardHeaderIcon}>
            <Icon iconName={isEngineer ? "Contact" : "People"} />
          </div>
          <div className={styles.cardHeaderTitleWrap}>
            <strong className={styles.cardHeaderTitle}>{row.groupLabel}</strong>
            <span className={styles.cardHeaderSubtitle}>{isEngineer ? "Kỹ sư xử lý" : "Đội hỗ trợ"}</span>
          </div>
        </div>
      </div>

      <ul className={styles.statGrid}>
        <li className={styles.statItem}>
          <span className={styles.statLabel}>Đã phân công</span>
          <span className={`${styles.statValue} ${styles.statValuePrimary}`}>{row.assigned}</span>
        </li>
        <li className={styles.statItem}>
          <span className={styles.statLabel}>Đang xử lý</span>
          <span className={`${styles.statValue} ${styles.statValuePrimary}`}>{row.inProgress}</span>
        </li>
        <li className={styles.statItem}>
          <span className={styles.statLabel}>Đang chờ</span>
          <span className={`${styles.statValue} ${row.waiting > 0 ? styles.statValueWarning : styles.statValueMuted}`}>{row.waiting}</span>
        </li>
        <li className={styles.statItem}>
          <span className={styles.statLabel}>Đã giải quyết</span>
          <span className={`${styles.statValue} ${(row.resolved ?? 0) > 0 ? styles.statValueSuccess : styles.statValueMuted}`}>{row.resolved ?? 0}</span>
        </li>
        <li className={styles.statItem}>
          <span className={styles.statLabel}>Quá hạn</span>
          <span className={`${styles.statValue} ${!isOverdueUnavailable && overdueVal > 0 ? styles.statValueDanger : styles.statValueMuted}`}>{count(row.overdue)}</span>
        </li>
        <li className={styles.statItem}>
          <span className={styles.statLabel}>Đã đóng</span>
          <span className={`${styles.statValue} ${row.closed > 0 ? styles.statValueSuccess : styles.statValueMuted}`}>{row.closed}</span>
        </li>
      </ul>

      <div className={styles.worklogDurationStrip}>
        <span>Thời lượng nhật ký công việc</span>
        <strong>{duration(row)}</strong>
      </div>

      {isEngineer && onOpenEngineer && (
        <ViewButton variant="full" label="Xem phiếu" onClick={() => onOpenEngineer(row)} />
      )}
    </li>
  );
};

const WorkloadTable: React.FC<{ readonly rows: readonly IReportWorkloadRow[]; readonly onOpenEngineer?: (row: IReportWorkloadRow) => void }> = ({ rows, onOpenEngineer }) => {
  const columns: Column<IReportWorkloadRow>[] = [
    { id: "group", title: "Nhóm", width: "120px", render: (row) => row.groupLabel },
    { id: "assigned", title: "Đã phân công", width: "80px", render: (row) => row.assigned },
    { id: "inProgress", title: "Đang xử lý", width: "90px", render: (row) => row.inProgress },
    { id: "waiting", title: "Đang chờ", width: "80px", render: (row) => row.waiting },
    { id: "resolved", title: "Đã giải quyết", width: "90px", render: (row) => row.resolved ?? 0 },
    { id: "overdue", title: "Quá hạn", width: "80px", render: (row) => count(row.overdue) },
    { id: "closed", title: "Đã đóng", width: "80px", render: (row) => row.closed },
    { id: "duration", title: "Thời lượng nhật ký công việc", width: "170px", render: duration },
    ...(onOpenEngineer && rows.some((row) => row.groupKind === "Engineer") ? [{
      id: "drilldown", title: "Chi tiết", width: "110px", sticky: "right", render: (row: IReportWorkloadRow) => row.groupKind === "Engineer"
        ? <ViewButton variant="full" label="Xem phiếu" onClick={() => onOpenEngineer(row)} />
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
  const teamPagination = usePagination(teams, 10, [state]);
  const engineerPagination = usePagination(engineers, 10, [state]);

  if (state.kind !== "ready") {
    if (state.kind === "idle") return <MessageBar role="status">Chưa tải khối lượng công việc.</MessageBar>;
    if (state.kind === "loading") return <ProgressIndicator aria-label="Đang tải khối lượng công việc" label="Đang tải khối lượng công việc" />;
    if (state.kind === "empty") return (
      <EmptyState
        compact
        iconName="People"
        title="Không có dữ liệu khối lượng công việc"
        description="Không có phân công phiếu cho đội hỗ trợ hoặc kỹ sư nào trong kỳ báo cáo này."
      />
    );
    return (
      <MessageBar
        actions={
          <DefaultButton
            className={styles.retryButton}
            iconProps={{ iconName: "Refresh" }}
            onClick={onRetry}
            text="Thử lại"
          />
        }
        className={styles.errorMessageBar}
        isMultiline={false}
        messageBarType={MessageBarType.error}
        role="alert"
      >
        Không thể tải khối lượng công việc. Vui lòng thử lại.
      </MessageBar>
    );
  }

  const renderRows = (rows: readonly IReportWorkloadRow[], pagination: IPaginationResult<IReportWorkloadRow>) => {
    if (rows.length === 0) return (
      <EmptyState
        compact
        iconName="ContactCard"
        title="Không có phân công phù hợp"
        description="Không tìm thấy bản ghi phân công nào trong nhóm này."
      />
    );
    return layoutMode === "mobile"
      ? <><ul className={styles.cardList}>{pagination.paginatedItems.map((row) => <WorkloadCard key={`${row.groupKind}:${row.groupKey}`} row={row} onOpenEngineer={onOpenEngineer} />)}</ul><CompactPagination {...pagination} totalItems={rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="nhóm" /></>
      : <><WorkloadTable rows={pagination.paginatedItems} onOpenEngineer={onOpenEngineer} /><CompactPagination {...pagination} totalItems={rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="nhóm" /></>;
  };

  return (
    <div data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}>
      <ReportDataQualityNotice compact dataQuality={state.dataQuality} />
      <section aria-labelledby="report-workload-teams">
        <h3 className={styles.subHeading} id="report-workload-teams">Đội hỗ trợ</h3>
        {renderRows(teams, teamPagination)}
      </section>
      <hr className={styles.sectionDivider} aria-hidden="true" />
      <section aria-labelledby="report-workload-engineers">
        <h3 className={styles.subHeading} id="report-workload-engineers">Kỹ sư</h3>
        <ReportWorkloadChart rows={engineers} />
        {renderRows(engineers, engineerPagination)}
      </section>
    </div>
  );
};

export default ReportWorkloadReport;
