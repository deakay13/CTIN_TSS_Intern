import { DefaultButton, Icon, MessageBar, MessageBarType, ProgressIndicator, TooltipHost } from "@fluentui/react";
import * as React from "react";
import type { IReportCustomerProjectMetrics } from "../../domain/models/ReportDetailModels";
import type { IReportCustomerProjectState } from "../../viewmodels/useReportCustomerProjectVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "../../styles/ReportPhase2.module.scss";
import { ReportSlaCompositionChart } from "./charts/ReportSlaCompositionChart";
import { buildCustomerProjectBreachRanking } from "./charts/ReportChartData";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { usePagination } from "@core/ui/pagination";
import { CompactPagination } from "../CompactPagination";
import { EmptyState, ViewButton } from "@core/ui";
import ReportDataQualityNotice from "../ReportDataQualityNotice";
import { formatTicketTypeDisplay } from "@features/supportCore";

const renderDimensionBadges = (
  values: readonly { readonly key: string; readonly count: number }[],
  formatKey: (key: string) => string = (key) => key,
): React.ReactNode => {
  if (!values || values.length === 0) return REPORT_UNAVAILABLE_DISPLAY;
  return (
    <div className={styles.dimensionBadgeContainer}>
      {values.map((v, i) => (
        <span key={`${v.key}-${i}`} className={styles.dimensionBadge}>
          <span className={styles.dimensionBadgeKey}>{formatKey(v.key)}:</span>
          <span className={styles.dimensionBadgeCount}>{v.count}</span>
        </span>
      ))}
    </div>
  );
};

const rowLabel = (row: IReportCustomerProjectMetrics): string => {
  if (row.isOutOfScope) return `Ngoài phạm vi / Khách hàng: ${row.customerCode ?? REPORT_UNAVAILABLE_DISPLAY}`;
  if (row.grain === "Customer") return `Khách hàng: ${row.customerCode ?? REPORT_UNAVAILABLE_DISPLAY}`;
  if (row.grain === "Project") return `Dự án: ${row.projectCode ?? REPORT_UNAVAILABLE_DISPLAY}`;
  return `${row.customerCode ?? REPORT_UNAVAILABLE_DISPLAY} / ${row.projectCode ?? REPORT_UNAVAILABLE_DISPLAY}`;
};

export const ReportCustomerProjectReport: React.FC<{
  readonly state: IReportCustomerProjectState;
  readonly layoutMode: ReportPhase2LayoutMode;
  readonly isExporting?: boolean;
  onDrilldown?(row: IReportCustomerProjectMetrics): void;
  onExport?(): void;
  onLoad?(): void;
  onRetry(): void;
}> = ({ state, layoutMode, isExporting, onDrilldown, onExport, onLoad, onRetry }) => {
  const reportRows = state.kind === "ready" ? [...state.rows] : [];
  const pagination = usePagination(reportRows, 10, [state]);

  if (state.kind === "loading") return <ProgressIndicator label="Đang tải báo cáo khách hàng và dự án" />;
  if (state.kind === "error") return (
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
    >
      Không thể tải báo cáo khách hàng và dự án.
    </MessageBar>
  );
  if (state.kind === "idle") return (
    <MessageBar
      actions={
        onLoad ? (
          <DefaultButton
            className={styles.retryButton}
            iconProps={{ iconName: "Refresh" }}
            onClick={onLoad}
            text="Tải báo cáo"
          />
        ) : undefined
      }
      className={styles.errorMessageBar}
      isMultiline={false}
    >
      Chưa tải dữ liệu.
    </MessageBar>
  );
  if (state.kind !== "ready") return (
    <EmptyState
      compact
      iconName="CityNext"
      title="Không có dữ liệu khách hàng & dự án"
      description="Không có thông tin phiếu theo khách hàng hoặc dự án trong bộ lọc hiện tại."
    />
  );

  const columns: Column<IReportCustomerProjectMetrics>[] = [
    { id: "customer", title: "Khách hàng", width: "100px", render: (row) => (
      <TooltipHost content={row.isOutOfScope ? "SN ngoài phạm vi" : row.customerName || row.customerCode || REPORT_UNAVAILABLE_DISPLAY}>
        <span>{row.customerCode ?? REPORT_UNAVAILABLE_DISPLAY}</span>
      </TooltipHost>
    ) },
    { id: "project", title: "Dự án", width: "100px", render: (row) => (
      <TooltipHost content={row.isOutOfScope ? "Bổ sung sau khi hiệu chỉnh phạm vi" : row.projectName || row.projectCode || REPORT_UNAVAILABLE_DISPLAY}>
        <span>{row.isOutOfScope ? "Bổ sung sau" : row.projectCode ?? REPORT_UNAVAILABLE_DISPLAY}</span>
      </TooltipHost>
    ) },
    { id: "volume", title: "Số lượng", width: "80px", render: (row) => row.ticketVolume },
    { id: "met", title: "Đạt SLA", width: "80px", render: (row) => row.slaMetCount },
    { id: "breached", title: "Vi phạm SLA", width: "90px", render: (row) => row.slaBreachedCount },
    { id: "notConfigured", title: "Chưa cấu hình", width: "110px", render: (row) => row.slaNotConfiguredCount },
    { id: "response", title: "Phản hồi P90 (phút)", width: "150px", render: (row) => row.responseTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : row.responseTimeMinutes },
    { id: "resolution", title: "Giải quyết P90 (phút)", width: "160px", render: (row) => row.resolutionTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : row.resolutionTimeMinutes },
    { id: "ticketType", title: "Loại phiếu", width: "160px", render: (row) => renderDimensionBadges(row.topTicketTypes, formatTicketTypeDisplay) },
    { id: "rootCause", title: "Nguyên nhân gốc", width: "170px", render: (row) => renderDimensionBadges(row.topRootCauses) },
    ...(onDrilldown ? [{
      id: "drilldown",
      title: "Chi tiết",
      width: "140px",
      sticky: "right",
      render: (row: IReportCustomerProjectMetrics) => row.isOutOfScope || row.customerCode || row.projectCode ? (
        <ViewButton
          variant="full"
          label="Xem phiếu"
          onClick={() => {
            // eslint-disable-next-line no-console
            console.info("[TSS_REP_UI_CLICK_VIEW_TICKETS]", JSON.stringify({
              timestamp: new Date().toISOString(),
              grain: row.grain,
              customerCode: row.customerCode,
              customerName: row.customerName,
              projectCode: row.projectCode,
              projectName: row.projectName,
              ticketVolume: row.ticketVolume,
              slaMetCount: row.slaMetCount,
              slaBreachedCount: row.slaBreachedCount,
              slaNotConfiguredCount: row.slaNotConfiguredCount,
              topTicketTypes: row.topTicketTypes,
              topRootCauses: row.topRootCauses,
            }, null, 2));
            onDrilldown(row);
          }}
          aria-label={`Xem phiếu ${rowLabel(row)}`}
        />
      ) : null,
    } as Column<IReportCustomerProjectMetrics>] : []),
  ];

  const renderCharts = () => {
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

  if (layoutMode === "mobile") {
    return (
      <div>
        <ReportDataQualityNotice compact dataQuality={state.dataQuality} />
        {renderCharts()}
        <ul className={styles.cardList}>
          {pagination.paginatedItems.map((row) => (
            <li className={styles.card} data-report-row="customer-project-card" key={`${row.isOutOfScope ? "oos" : "canonical"}:${row.grain}:${row.customerCode ?? ""}:${row.projectCode ?? ""}`}>
              <div className={styles.cardHeader}>
                <div className={styles.cardHeaderLeft}>
                  <div className={styles.cardHeaderIcon}>
                    <Icon iconName={row.grain === "Customer" ? "CityNext" : row.grain === "Project" ? "Suitcase" : "Org"} />
                  </div>
                  <div className={styles.cardHeaderTitleWrap}>
                    <TooltipHost content={`${row.customerName || row.customerCode || ""} / ${row.projectName || row.projectCode || ""}`}>
                      <strong className={styles.cardHeaderTitle}>{rowLabel(row)}</strong>
                    </TooltipHost>
                  </div>
                </div>
                <span className={styles.badge}>{row.ticketVolume} phiếu</span>
              </div>

              <ul className={`${styles.statGrid} ${styles.statGridFourCols}`}>
                <li className={styles.statItem}>
                  <span className={styles.statLabel}>Số lượng</span>
                  <span className={`${styles.statValue} ${styles.statValuePrimary}`}>{row.ticketVolume}</span>
                </li>
                <li className={styles.statItem}>
                  <span className={styles.statLabel}>Đạt SLA</span>
                  <span className={`${styles.statValue} ${row.slaMetCount > 0 ? styles.statValueSuccess : styles.statValueMuted}`}>{row.slaMetCount}</span>
                </li>
                <li className={styles.statItem}>
                  <span className={styles.statLabel}>Vi phạm SLA</span>
                  <span className={`${styles.statValue} ${row.slaBreachedCount > 0 ? styles.statValueDanger : styles.statValueMuted}`}>{row.slaBreachedCount}</span>
                </li>
                <li className={styles.statItem}>
                  <span className={styles.statLabel}>Chưa cấu hình</span>
                  <span className={`${styles.statValue} ${styles.statValueMuted}`}>{row.slaNotConfiguredCount}</span>
                </li>
              </ul>

              <div className={styles.timeInfoRow}>
                <div className={styles.timeInfoItem}>
                  <span className={styles.timeInfoLabel}>Thời gian phản hồi P90</span>
                  <span className={styles.timeInfoValue}>
                    {row.responseTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : `${row.responseTimeMinutes} phút`}
                  </span>
                </div>
                <div className={styles.timeInfoItem}>
                  <span className={styles.timeInfoLabel}>Thời gian giải quyết P90</span>
                  <span className={styles.timeInfoValue}>
                    {row.resolutionTimeMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : `${row.resolutionTimeMinutes} phút`}
                  </span>
                </div>
              </div>

              <div className={styles.dimensionSection}>
                <span className={styles.dimensionSectionLabel}>Loại phiếu: </span>
                {renderDimensionBadges(row.topTicketTypes, formatTicketTypeDisplay)}
              </div>

              <div className={styles.dimensionSection}>
                <span className={styles.dimensionSectionLabel}>Nguyên nhân gốc: </span>
                {renderDimensionBadges(row.topRootCauses)}
              </div>

              {onDrilldown && (row.isOutOfScope || row.customerCode || row.projectCode) && (
                <ViewButton
                  variant="full"
                  label="Xem phiếu"
                  onClick={() => onDrilldown(row)}
                  aria-label={`Xem phiếu ${rowLabel(row)}`}
                />
              )}
            </li>
          ))}
        </ul>
        <CompactPagination {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" />
      </div>
    );
  }

  return (
    <div className={styles.tableRegion} role="region" aria-label="Chỉ số khách hàng và dự án">
      <ReportDataQualityNotice compact dataQuality={state.dataQuality} />
      {renderCharts()}
      <DataTable columns={columns} items={pagination.paginatedItems} scrollMode="page" />
      <CompactPagination {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" />
    </div>
  );
};

export default ReportCustomerProjectReport;
