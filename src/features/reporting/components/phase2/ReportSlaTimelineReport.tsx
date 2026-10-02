import { DefaultButton, Icon, MessageBar, MessageBarType, ProgressIndicator } from "@fluentui/react";
import * as React from "react";
import type { IReportSlaTimelineEventMetric, IReportSlaTimelineMetrics } from "../../domain/models/ReportDetailModels";
import type { IReportSlaTimelineState } from "../../viewmodels/useReportSlaTimelineVM";
import type { IReportDateRange } from "../../domain/models/ReportQuery";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "../../styles/ReportPhase2.module.scss";
import { ReportSlaTimelineChart } from "./charts/ReportSlaTimelineChart";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { usePagination } from "@core/ui/pagination";
import { CompactPagination } from "../CompactPagination";
import { DropdownField, EmptyState } from "@core/ui";
import ReportSectionHeader from "./ReportSectionHeader";
import { buildSlaTimelineGroups } from "./charts/ReportChartData";
import ReportDataQualityNotice from "../ReportDataQualityNotice";

const metricText = (metric: IReportSlaTimelineEventMetric): string => metric.availability === "unavailable"
  ? REPORT_UNAVAILABLE_DISPLAY
  : `${metric.eventCount} · ${metric.affectedTicketSlaCount} · ${metric.rate === null ? REPORT_UNAVAILABLE_DISPLAY : `${(metric.rate * 100).toFixed(1)}%`}`;

const renderSeverityBadge = (value: string): React.ReactNode => {
  const normalized = value.toLowerCase();
  let badgeClass = styles.badge;
  switch (normalized) {
    case "critical":
      badgeClass = `${styles.badge} ${styles.badgeCritical}`;
      break;
    case "high":
      badgeClass = `${styles.badge} ${styles.badgeHigh}`;
      break;
    case "medium":
      badgeClass = `${styles.badge} ${styles.badgeMedium}`;
      break;
    case "low":
      badgeClass = `${styles.badge} ${styles.badgeLow}`;
      break;
    case "warranty":
      break;
  }
  return <span className={badgeClass}>{value}</span>;
};

export const ReportSlaTimelineReport: React.FC<{ readonly state: IReportSlaTimelineState; readonly dateRange: IReportDateRange; readonly layoutMode: ReportPhase2LayoutMode; readonly isExporting?: boolean; onExport?(): void; onLoad?(): void; onRetry(): void }> = ({ state, dateRange, layoutMode, isExporting, onExport, onLoad, onRetry }) => {
  const reportRows = state.kind === "ready" ? [...state.rows] : [];
  const pagination = usePagination(reportRows, 10, [state]);
  
  // State for Chart Filter
  const groups = React.useMemo(() => buildSlaTimelineGroups(reportRows), [reportRows]);
  const [selectedKey, setSelectedKey] = React.useState<string | undefined>();
  React.useEffect(() => {
    if (groups.length > 0 && (!selectedKey || !groups.find((g) => g.key === selectedKey))) {
      setSelectedKey(groups[0].key);
    }
  }, [groups, selectedKey]);
  const activeGroup = React.useMemo(() => groups.find((g) => g.key === selectedKey) || groups[0], [groups, selectedKey]);

  // Controls cho Header
  const dropdownOptions = React.useMemo(() => groups.map((g) => ({ value: g.key, label: g.label })), [groups]);

  const totalEligibleByDay = React.useMemo(() => {
    const totals: Record<string, number> = {};
    for (const row of reportRows) {
      totals[row.day] = (totals[row.day] || 0) + row.eligibleTicketSlaCount;
    }
    return totals;
  }, [reportRows]);

  const dropdownControls = groups.length > 0 ? (
    <DropdownField
      value={selectedKey}
      options={dropdownOptions}
      onChange={setSelectedKey}
      searchable={groups.length > 5}
      searchPlaceholder="Tìm kiếm..."
    />
  ) : undefined;

  const renderHeader = () => (
    <ReportSectionHeader
      title="Diễn biến SLA"
      titleId="report-sla-timeline-title"
      subtitle="Tỷ lệ các sự kiện SLA phát sinh theo ngày."
      isExporting={isExporting}
      onExport={onExport}
      controls={state.kind === "ready" ? dropdownControls : undefined}
    />
  );

  if (state.kind === "loading") return <>{renderHeader()}<ProgressIndicator label="Đang tải diễn biến SLA" /></>;
  if (state.kind === "error") return (
    <>
      {renderHeader()}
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
        Không thể tải diễn biến SLA.
      </MessageBar>
    </>
  );
  if (state.kind === "idle") return (
    <>
      {renderHeader()}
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
    </>
  );
  if (state.kind !== "ready") return (
    <>
      {renderHeader()}
      <EmptyState
        compact
        iconName="TimelineDelivery"
        title="Không có dữ liệu diễn biến SLA"
        description="Không có sự kiện SLA nào phát sinh theo ngày trong phạm vi đã chọn."
      />
    </>
  );

  const columns: Column<IReportSlaTimelineMetrics>[] = [
    { id: "day", title: "Ngày", width: "100px", render: (row) => row.day },
    { id: "severity", title: "Mức độ sự cố", width: "100px", render: (row) => renderSeverityBadge(row.severityKey) },
    { id: "snapshot", title: "Mã SLA", width: "140px", render: (row) => row.slaDefinitionKey.split("@")[0] },
    { 
      id: "eligible", 
      title: (
        <span style={{ whiteSpace: "normal", display: "inline-block", lineHeight: "1.25" }}>
          SLA đủ điều kiện
          <br />
          (Tỷ trọng %)
        </span>
      ), 
      width: "160px", 
      render: (row) => {
        const total = totalEligibleByDay[row.day] || 0;
        const ratio = total === 0 ? 0 : (row.eligibleTicketSlaCount / total) * 100;
        return `${row.eligibleTicketSlaCount} (${ratio.toFixed(1)}%)`;
      }
    },
    { id: "warn", title: "Cảnh báo", width: "140px", render: (row) => metricText(row.warning) },
    { id: "breach", title: "Vi phạm", width: "140px", render: (row) => metricText(row.breach) },
    { id: "pause", title: "Tạm dừng", width: "140px", render: (row) => metricText(row.pause) },
    { id: "resume", title: "Tiếp tục", width: "140px", render: (row) => metricText(row.resume) },
    { id: "escalation", title: "Chuyển cấp", width: "140px", render: (row) => metricText(row.escalation) },
  ];
  
  if (layoutMode === "mobile") {
    return (
      <div>
        <ReportDataQualityNotice compact dataQuality={state.dataQuality} />
        {renderHeader()}
        <ReportSlaTimelineChart activeGroup={activeGroup} dateRange={dateRange} layoutMode={layoutMode} />
        <ul className={styles.cardList}>
          {pagination.paginatedItems.map((row) => {
            const total = totalEligibleByDay[row.day] || 0;
            const ratio = total === 0 ? 0 : (row.eligibleTicketSlaCount / total) * 100;
            return (
              <li className={styles.card} data-report-row="sla-timeline-card" key={`${row.day}:${row.severityKey}:${row.slaDefinitionKey}`}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardHeaderLeft}>
                    <div className={styles.cardHeaderIcon}>
                      <Icon iconName="TimelineDelivery" />
                    </div>
                    <div className={styles.cardHeaderTitleWrap}>
                      <strong className={styles.cardHeaderTitle}>{row.day}</strong>
                      <span className={styles.cardHeaderSubtitle}>{row.slaDefinitionKey}</span>
                    </div>
                  </div>
                  {renderSeverityBadge(row.severityKey)}
                </div>

                <div className={styles.timelineEligibleBanner}>
                  <span>SLA đủ điều kiện: </span>
                  <strong>{row.eligibleTicketSlaCount} ({ratio.toFixed(1)}%)</strong>
                </div>

                <ul className={styles.eventGrid}>
                  <li className={`${styles.eventPill} ${styles.eventWarning}`}>
                    <span className={styles.eventPillLabel}>Cảnh báo: </span>
                    <span className={styles.eventPillValue}>{metricText(row.warning)}</span>
                  </li>
                  <li className={`${styles.eventPill} ${styles.eventBreach}`}>
                    <span className={styles.eventPillLabel}>Vi phạm: </span>
                    <span className={styles.eventPillValue}>{metricText(row.breach)}</span>
                  </li>
                  <li className={`${styles.eventPill} ${styles.eventPause}`}>
                    <span className={styles.eventPillLabel}>Tạm dừng: </span>
                    <span className={styles.eventPillValue}>{metricText(row.pause)}</span>
                  </li>
                  <li className={`${styles.eventPill} ${styles.eventResume}`}>
                    <span className={styles.eventPillLabel}>Tiếp tục: </span>
                    <span className={styles.eventPillValue}>{metricText(row.resume)}</span>
                  </li>
                  <li className={`${styles.eventPill} ${styles.eventEscalation}`}>
                    <span className={styles.eventPillLabel}>Chuyển cấp: </span>
                    <span className={styles.eventPillValue}>{metricText(row.escalation)}</span>
                  </li>
                </ul>
              </li>
            );
          })}
        </ul>
        <CompactPagination {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" />
      </div>
    );
  }
  
  return (
    <div className={styles.tableRegion} role="region" aria-label="Chỉ số diễn biến SLA">
      <ReportDataQualityNotice compact dataQuality={state.dataQuality} />
      {renderHeader()}
      <ReportSlaTimelineChart activeGroup={activeGroup} dateRange={dateRange} layoutMode={layoutMode} />
      <DataTable columns={columns} items={pagination.paginatedItems} scrollMode="page" />
      <CompactPagination {...pagination} totalItems={state.rows.length} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" />
    </div>
  );
};

export default ReportSlaTimelineReport;
