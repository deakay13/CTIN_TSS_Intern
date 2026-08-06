import { DefaultButton, Icon, MessageBar, MessageBarType, PrimaryButton, ProgressIndicator, Spinner, SpinnerSize } from "@fluentui/react";
import * as React from "react";
import type { IReportCustomerProjectMetrics } from "../../domain/models/ReportDetailModels";
import type { IReportCustomerProjectState } from "../../viewmodels/useReportCustomerProjectVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "./ReportPhase2.module.scss";
import { ReportSlaCompositionChart } from "./charts/ReportSlaCompositionChart";
import { buildCustomerProjectBreachRanking } from "./charts/ReportChartData";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination } from "@core/ui/pagination";

const dimensions = (values: readonly { readonly key: string; readonly count: number }[]): string => values.map((value) => `${value.key}: ${value.count}`).join(", ") || REPORT_UNAVAILABLE_DISPLAY;
const rowLabel = (row: IReportCustomerProjectMetrics): string => {
  if (row.grain === "Customer") return `Khách hàng: ${row.customerCode ?? REPORT_UNAVAILABLE_DISPLAY}`;
  if (row.grain === "Project") return `Dự án: ${row.projectCode ?? REPORT_UNAVAILABLE_DISPLAY}`;
  return `${row.customerCode ?? REPORT_UNAVAILABLE_DISPLAY} / ${row.projectCode ?? REPORT_UNAVAILABLE_DISPLAY}`;
};



export const ReportCustomerProjectReport: React.FC<{ readonly state: IReportCustomerProjectState; readonly layoutMode: ReportPhase2LayoutMode; readonly isExporting?: boolean; onDrilldown?(row: IReportCustomerProjectMetrics): void; onExport?(): void; onRetry(): void }> = ({ state, layoutMode, isExporting, onDrilldown, onExport, onRetry }) => {
  const reportRows = state.kind === "ready" ? [...state.rows] : [];
  const pagination = usePagination(reportRows, 20, [state]);

  if (state.kind === "loading") return <ProgressIndicator label="Đang tải báo cáo khách hàng và dự án" />;
  if (state.kind === "error") return <MessageBar actions={<DefaultButton className={styles.workloadAction} onClick={onRetry} text="Thử lại" />} messageBarType={MessageBarType.error}>Không thể tải báo cáo khách hàng và dự án.</MessageBar>;
  if (state.kind !== "ready") return <MessageBar>{state.kind === "empty" ? "Không có dữ liệu." : "Chưa tải dữ liệu."}</MessageBar>;
  const columns: Column<IReportCustomerProjectMetrics>[] = [
    { id: "customer", title: "Khách hàng", width: "100px", render: (row) => row.customerCode ?? REPORT_UNAVAILABLE_DISPLAY },
    { id: "project", title: "Dự án", width: "100px", render: (row) => row.projectCode ?? REPORT_UNAVAILABLE_DISPLAY },
    { id: "volume", title: "Số lượng", width: "80px", render: (row) => row.ticketVolume },
    { id: "met", title: "Đạt SLA", width: "80px", render: (row) => row.slaMetCount },
    { id: "breached", title: "Vi phạm SLA", width: "90px", render: (row) => row.slaBreachedCount },
    { id: "notConfigured", title: "Chưa cấu hình", width: "110px", render: (row) => row.slaNotConfiguredCount },
    { id: "response", title: "Phản hồi trung bình (phút)", width: "150px", render: (row) => row.responseTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : row.responseTimeMinutes },
    { id: "resolution", title: "Giải quyết trung bình (phút)", width: "160px", render: (row) => row.resolutionTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : row.resolutionTimeMinutes },
    { id: "ticketType", title: "Loại phiếu", width: "130px", render: (row) => dimensions(row.topTicketTypes) },
    { id: "rootCause", title: "Nguyên nhân gốc", width: "140px", render: (row) => dimensions(row.topRootCauses) },
    ...(onDrilldown ? [{ id: "drilldown", title: "Chi tiết", width: "110px", render: (row: IReportCustomerProjectMetrics) => <DefaultButton className={styles.workloadAction} onClick={() => onDrilldown(row)} text="Xem phiếu" ariaLabel={`Xem phiếu ${rowLabel(row)}`} /> } as Column<IReportCustomerProjectMetrics>] : []),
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

  const renderCharts = () => {
    // The service returns CustomerProject rows. Aggregate them by dimension
    // for the two visual summaries instead of filtering for grains that are
    // not returned by the current read policy.
    const customers = buildCustomerProjectBreachRanking(state.rows, "customer", 10);
    const projects = buildCustomerProjectBreachRanking(state.rows, "project", 10);

    return (
      <div className={styles.customerProjectCharts}>
        <div className={styles.customerProjectChartSlot}>
          <ReportSlaCompositionChart title="Tỷ trọng vi phạm SLA theo Khách hàng" data={customers} />
        </div>
        <div className={styles.customerProjectChartSlot}>
          <ReportSlaCompositionChart title="Tỷ trọng vi phạm SLA theo Dự án" data={projects} />
        </div>
      </div>
    );
  };

  if (layoutMode === "mobile") return <div>{onExport && renderExportButton()}{renderCharts()}<ul className={styles.cardList}>{pagination.paginatedItems.map((row) => <li className={styles.card} data-report-row="customer-project-card" key={`${row.grain}:${row.customerCode ?? ""}:${row.projectCode ?? ""}`}><strong>{rowLabel(row)}</strong><span>Số lượng: {row.ticketVolume}; Đạt SLA: {row.slaMetCount}; Vi phạm SLA: {row.slaBreachedCount}; Chưa cấu hình: {row.slaNotConfiguredCount}</span><span>Thời gian phản hồi trung bình: {row.responseTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : row.responseTimeMinutes}; Thời gian giải quyết trung bình: {row.resolutionTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : row.resolutionTimeMinutes}</span><span>Loại phiếu: {dimensions(row.topTicketTypes)}; Nguyên nhân gốc: {dimensions(row.topRootCauses)}</span>{onDrilldown && <PrimaryButton className={styles.workloadAction} onClick={() => onDrilldown(row)} text="Xem phiếu" ariaLabel={`Xem phiếu ${rowLabel(row)}`} />}</li>)}</ul><PaginationControls {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" /></div>;
  return <div className={styles.tableRegion} role="region" aria-label="Chỉ số khách hàng và dự án">{onExport && renderExportButton()}{renderCharts()}<DataTable columns={columns} items={pagination.paginatedItems} scrollMode="page" /><PaginationControls {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" /></div>;
};
export default ReportCustomerProjectReport;
