import * as React from "react";

import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportCustomerProjectMetrics, ReportDrilldownPopulation, ReportMetricKey } from "../../domain/models/ReportDetailModels";
import type { IReportQuery } from "../../domain/models/ReportQuery";
import type { ReportType } from "../../domain/models/ReportSavedView";
import type { IReportPhase2Services } from "../../services/createReportPhase2Services";
import { useReportCustomerProjectVM } from "../../viewmodels/useReportCustomerProjectVM";
import {
  useReportDrilldownVM,
  type IReportDrilldownState,
  type IReportSlaRiskState,
} from "../../viewmodels/useReportDrilldownVM";
import { useReportSlaTimelineVM } from "../../viewmodels/useReportSlaTimelineVM";
import { useReportWorkloadVM } from "../../viewmodels/useReportWorkloadVM";
import ReportCustomerProjectReport from "./ReportCustomerProjectReport";
import ReportDrilldownList, { type ReportPhase2LayoutMode } from "./ReportDrilldownList";
import ReportSlaRiskWidget from "./ReportSlaRiskWidget";
import ReportSlaTimelineReport from "./ReportSlaTimelineReport";
import ReportWorkloadReport from "./ReportWorkloadReport";
import styles from "./ReportPhase2.module.scss";

export type { IReportPhase2Services } from "../../services/createReportPhase2Services";

export interface IReportPhase2PanelProps {
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly services: IReportPhase2Services;
  onOpenTicket(ticketId: number): void;
  onRequestExport?(reportType: ReportType, query: IReportQuery): void;
  readonly metricSelection?: ReportMetricKey;
  readonly viewportWidth?: number;
  readonly drilldownState?: IReportDrilldownState;
  readonly slaRiskState?: IReportSlaRiskState;
}

export interface IReportPhase2PanelHandle {
  openMetric(metric: ReportMetricKey): Promise<void>;
}

const REPORT_METRIC_LABELS: Readonly<Record<ReportMetricKey, string>> = {
  new: "Mới", open: "Đang mở", inProgress: "Đang xử lý", waiting: "Đang chờ",
  resolved: "Đã giải quyết", closed: "Đã đóng", critical: "Nghiêm trọng",
  unassigned: "Chưa phân công", atRisk: "Có nguy cơ trễ SLA", breached: "Vi phạm SLA",
};

const formatReportInstant = (value: string): string => new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date(value));

const selectedLabels = (
  selected: readonly string[],
  candidates: readonly { readonly key: string; readonly label: string }[],
): readonly string[] => selected.map((key) => candidates.find((candidate) => candidate.key === key)?.label)
  .filter((label): label is string => label !== undefined);

const describeFilter = (query: IReportQuery, options: IReportFilterOptionSnapshot): string => {
  const selectedCount = query.filter.regionKeys.length
    + query.filter.customerCodes.length
    + query.filter.projectCodes.length
    + query.filter.teamKeys.length
    + query.filter.assigneeEmails.length
    + query.filter.ticketTypeKeys.length
    + query.filter.severityKeys.length
    + query.filter.statusKeys.length
    + query.filter.slaStatusKeys.length;
  const labels = [
    ...selectedLabels(query.filter.regionKeys, options.regions),
    ...selectedLabels(query.filter.customerCodes, options.customers),
    ...selectedLabels(query.filter.projectCodes, options.projects),
    ...selectedLabels(query.filter.teamKeys, options.teams),
    ...selectedLabels(query.filter.assigneeEmails, options.assignees),
    ...selectedLabels(query.filter.ticketTypeKeys, options.ticketTypes),
    ...selectedLabels(query.filter.severityKeys, options.severities),
    ...selectedLabels(query.filter.statusKeys, options.statuses),
    ...selectedLabels(query.filter.slaStatusKeys, options.slaStatuses),
  ];
  if (selectedCount === 0) return "Tất cả bộ lọc";
  const unavailableCount = selectedCount - labels.length;
  if (labels.length === 0) return `${selectedCount} giá trị đã chọn chưa có nhãn danh mục`;
  return unavailableCount > 0
    ? `${labels.join(", ")}, ${unavailableCount} giá trị đã chọn chưa có nhãn danh mục`
    : labels.join(", ");
};

export const getReportPhase2LayoutMode = (viewportWidth: number): ReportPhase2LayoutMode => {
  if (viewportWidth <= 768) return "mobile";
  if (viewportWidth <= 1024) return "tablet";
  return "desktop";
};

const getWindowWidth = (): number => typeof window !== "undefined" && Number.isFinite(window.innerWidth)
  ? window.innerWidth
  : 1025;

const useViewportWidth = (override?: number): number => {
  const [windowWidth, setWindowWidth] = React.useState(getWindowWidth);
  React.useEffect(() => {
    if (override !== undefined || typeof window === "undefined") return undefined;
    const update = (): void => setWindowWidth(getWindowWidth());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [override]);
  return override === undefined ? windowWidth : override;
};

export const ReportPhase2Panel = React.forwardRef<IReportPhase2PanelHandle, IReportPhase2PanelProps>(({
  query,
  options,
  services,
  onOpenTicket,
  onRequestExport,
  metricSelection,
  viewportWidth,
  drilldownState,
  slaRiskState,
}, ref) => {
  const vm = useReportDrilldownVM({ query, options, services });
  const [selectedMetric, setSelectedMetric] = React.useState<ReportMetricKey | undefined>(metricSelection);
  const [focusRequestVersion, setFocusRequestVersion] = React.useState(0);
  const openNonMetric = React.useCallback((population: ReportDrilldownPopulation): void => {
    setSelectedMetric(undefined);
    setFocusRequestVersion((version) => version + 1);
    void vm.open(population);
  }, [vm.open]);
  const openWorkloadEngineer = React.useCallback((_workloadQuery: IReportQuery, population: ReportDrilldownPopulation): void => {
    openNonMetric(population);
  }, [openNonMetric]);
  const workload = useReportWorkloadVM({
    service: services.workload,
    query,
    options,
    onOpenEngineer: openWorkloadEngineer,
  });
  const customerProject = useReportCustomerProjectVM({ service: services.customerProject, query, options });
  const slaTimeline = useReportSlaTimelineVM({ service: services.slaTimeline, query, options });
  const openMetric = React.useCallback((metric: ReportMetricKey): Promise<void> => {
    setSelectedMetric(metric);
    setFocusRequestVersion((version) => version + 1);
    return vm.open({ kind: "Metric", metric });
  }, [vm.open]);
  const layoutMode = getReportPhase2LayoutMode(useViewportWidth(viewportWidth));
  const activeDrilldownState = drilldownState || vm.state;
  const activeSlaRiskState = slaRiskState || vm.slaRiskState;
  const openCustomerProject = React.useCallback((row: IReportCustomerProjectMetrics): void => {
    if (!row.customerCode && !row.projectCode) return;
    openNonMetric({
      kind: "CustomerProject",
      ...(row.customerCode ? { customerCode: row.customerCode } : {}),
      ...(row.projectCode ? { projectCode: row.projectCode } : {}),
    });
  }, [openNonMetric]);

  React.useImperativeHandle(ref, () => ({ openMetric }), [openMetric]);
  React.useEffect(() => {
    if (metricSelection) {
      setSelectedMetric(metricSelection);
      void vm.open({ kind: "Metric", metric: metricSelection });
    }
  }, [metricSelection, vm.open]);

  return (
    <section
      aria-label="Chi tiết báo cáo"
      className={styles.panel}
      data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}
      data-layout-mode={layoutMode}
      data-report-region="phase2"
    >
      <section className={styles.region} data-report-region="drilldown" aria-labelledby="report-drilldown-title">
        <h2 className={styles.heading} id="report-drilldown-title">Danh sách phiếu</h2>
        <p className={styles.contextSummary}>
          {selectedMetric && <><strong>Nguồn chỉ số: {REPORT_METRIC_LABELS[selectedMetric]}. </strong></>}
          Kỳ báo cáo: {formatReportInstant(query.dateRange.fromInclusive)} đến {formatReportInstant(query.dateRange.toExclusive)}. 
          Bộ lọc: {describeFilter(query, options)}. Múi giờ: Asia/Ho_Chi_Minh (GMT+7).
        </p>
        <ReportDrilldownList
          canPrevious={vm.canPrevious}
          focusRequestVersion={focusRequestVersion}
          layoutMode={layoutMode}
          onClose={vm.close}
          onNext={() => { void vm.next(); }}
          onOpenTicket={onOpenTicket}
          onPrevious={() => { void vm.previous(); }}
          onRetry={() => { void vm.retry(); }}
          state={activeDrilldownState}
        />
      </section>
      <section className={styles.region} data-report-region="sla-risk" aria-labelledby="report-sla-risk-title">
        <h2 className={styles.heading} id="report-sla-risk-title">Nguy cơ vi phạm SLA</h2>
        <ReportSlaRiskWidget layoutMode={layoutMode} onOpenTicket={onOpenTicket} onRetry={() => { void vm.retrySlaRisk(); }} state={activeSlaRiskState} />
      </section>
      <section className={styles.region} data-report-region="workload" aria-labelledby="report-workload-title">
        <h2 className={styles.heading} id="report-workload-title">Khối lượng công việc</h2>
        <ReportWorkloadReport
          layoutMode={layoutMode}
          onExport={() => { onRequestExport?.("Workload", query); }}
          onOpenEngineer={workload.openEngineer}
          onRetry={() => { void workload.retry(); }}
          state={workload.state}
        />
      </section>
      <section className={styles.region} data-report-region="customer-project" aria-labelledby="report-customer-project-title">
        <h2 className={styles.heading} id="report-customer-project-title">Khách hàng và dự án</h2>
        <ReportCustomerProjectReport layoutMode={layoutMode} onDrilldown={openCustomerProject} onExport={() => { onRequestExport?.("Customer", query); }} onRetry={() => { void customerProject.retry(); }} state={customerProject.state} />
      </section>
      <section className={styles.region} data-report-region="sla-timeline" aria-labelledby="report-sla-timeline-title">
        <h2 className={styles.heading} id="report-sla-timeline-title">Diễn biến SLA</h2>
        <ReportSlaTimelineReport layoutMode={layoutMode} onExport={() => { onRequestExport?.("SLA", query); }} onRetry={() => { void slaTimeline.retry(); }} state={slaTimeline.state} />
      </section>
    </section>
  );
});

ReportPhase2Panel.displayName = "ReportPhase2Panel";

export default ReportPhase2Panel;
