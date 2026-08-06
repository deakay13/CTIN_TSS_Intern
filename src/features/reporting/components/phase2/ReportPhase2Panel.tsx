import * as React from "react";

import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportCustomerProjectMetrics, ReportDrilldownPopulation, ReportMetricKey } from "../../domain/models/ReportDetailModels";
import type { IReportQuery } from "../../domain/models/ReportQuery";
import type { ReportType } from "../../domain/models/ReportSavedView";
import type { IReportPhase2Services } from "../../services/createReportPhase2Services";
import type { IReportRuntimeAccess } from "../../services/ReportServiceBundle";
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
  readonly capabilities?: Pick<IReportRuntimeAccess, "can">;
  readonly isExporting?: boolean;
  onOpenTicket(ticketId: number): void;
  onRequestExport?(reportType: ReportType, query: IReportQuery): void;
  readonly metricSelection?: ReportMetricKey;
  readonly viewportWidth?: number;
  readonly drilldownState?: IReportDrilldownState;
  readonly slaRiskState?: IReportSlaRiskState;
}

export interface IReportPhase2PanelHandle {
  openMetric(metric: ReportMetricKey): Promise<void>;
  open(population: ReportDrilldownPopulation): Promise<void>;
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
    if (
      override !== undefined ||
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function" ||
      typeof window.removeEventListener !== "function"
    ) return undefined;
    const update = (): void => setWindowWidth(getWindowWidth());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [override]);
  return override === undefined ? windowWidth : override;
};

interface IReportDrilldownAndSlaRiskRegionProps {
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly services: IReportPhase2Services;
  readonly capabilities: Pick<IReportRuntimeAccess, "can">;
  readonly layoutMode: ReportPhase2LayoutMode;
  readonly onOpenTicket: (ticketId: number) => void;
  readonly drilldownState?: IReportDrilldownState;
  readonly slaRiskState?: IReportSlaRiskState;
}

const ReportDrilldownAndSlaRiskRegion = React.forwardRef<IReportPhase2PanelHandle, IReportDrilldownAndSlaRiskRegionProps>(({
  query, options, services, capabilities, layoutMode, onOpenTicket, drilldownState, slaRiskState,
}, ref) => {
  const canDrilldown = capabilities.can("report.drill_down");
  const canSlaRisk = capabilities.can("report.sla_risk.view");
  const vm = useReportDrilldownVM({ query, options, services, loadSlaRisk: canSlaRisk });
  const [selectedMetric, setSelectedMetric] = React.useState<ReportMetricKey | undefined>();
  const [focusRequestVersion, setFocusRequestVersion] = React.useState(0);
  const openMetric = React.useCallback(async (metric: ReportMetricKey): Promise<void> => {
    if (!canDrilldown) return;
    setSelectedMetric(metric);
    setFocusRequestVersion((version) => version + 1);
    await vm.open({ kind: "Metric", metric });
  }, [canDrilldown, vm.open]);
  const open = React.useCallback(async (population: ReportDrilldownPopulation): Promise<void> => {
    if (!canDrilldown) return;
    if (population.kind === "Metric") {
      await openMetric(population.metric);
      return;
    }
    setSelectedMetric(undefined);
    setFocusRequestVersion((version) => version + 1);
    await vm.open(population);
  }, [canDrilldown, openMetric, vm.open]);
  React.useImperativeHandle(ref, () => ({ openMetric, open }), [open, openMetric]);
  const activeDrilldownState = drilldownState || vm.state;
  const activeSlaRiskState = slaRiskState || vm.slaRiskState;
  return <>
    {canDrilldown && (
      <section className={styles.region} data-report-region="drilldown" aria-labelledby="report-drilldown-title">
        <h2 className={styles.heading} id="report-drilldown-title">Danh sách phiếu</h2>
        {selectedMetric && (
          <p className={styles.contextSummary}>
            <strong>Nguồn chỉ số: {REPORT_METRIC_LABELS[selectedMetric]}.</strong>
          </p>
        )}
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
    )}
    {canSlaRisk && (
      <section className={styles.region} data-report-region="sla-risk" aria-labelledby="report-sla-risk-title">
        <h2 className={styles.heading} id="report-sla-risk-title">Nguy cơ vi phạm SLA</h2>
        <ReportSlaRiskWidget layoutMode={layoutMode} onOpenTicket={onOpenTicket} onRetry={() => { void vm.retrySlaRisk(); }} state={activeSlaRiskState} />
      </section>
    )}
  </>;
});

const ReportWorkloadRegion: React.FC<Pick<IReportPhase2PanelProps, "query" | "options" | "services" | "onRequestExport" | "isExporting"> & {
  readonly capabilities: Pick<IReportRuntimeAccess, "can">;
  readonly layoutMode: ReportPhase2LayoutMode;
  readonly onOpenEngineer: (query: IReportQuery, population: ReportDrilldownPopulation) => void;
}> = ({ query, options, services, capabilities, layoutMode, isExporting, onRequestExport, onOpenEngineer }) => {
  const workload = useReportWorkloadVM({ service: services.workload, query, options, onOpenEngineer });
  return capabilities.can("report.workload.view") ? (
    <section className={styles.region} data-report-region="workload" aria-labelledby="report-workload-title">
      <h2 className={styles.heading} id="report-workload-title">Khối lượng công việc</h2>
      <ReportWorkloadReport
        isExporting={isExporting}
        layoutMode={layoutMode}
        onExport={capabilities.can("report.export") ? () => { onRequestExport?.("Workload", query); } : undefined}
        onOpenEngineer={capabilities.can("report.drill_down") ? workload.openEngineer : undefined}
        onRetry={() => { void workload.retry(); }}
        state={workload.state}
      />
    </section>
  ) : null;
};

const ReportCustomerProjectRegion: React.FC<Pick<IReportPhase2PanelProps, "query" | "options" | "services" | "onRequestExport" | "isExporting"> & {
  readonly capabilities: Pick<IReportRuntimeAccess, "can">;
  readonly layoutMode: ReportPhase2LayoutMode;
  readonly onOpen: (row: IReportCustomerProjectMetrics) => void;
}> = ({ query, options, services, capabilities, layoutMode, isExporting, onRequestExport, onOpen }) => {
  const customerProject = useReportCustomerProjectVM({ service: services.customerProject, query, options });
  return capabilities.can("report.customer_project.view") ? (
    <section className={styles.region} data-report-region="customer-project" aria-labelledby="report-customer-project-title">
      <h2 className={styles.heading} id="report-customer-project-title">Khách hàng và dự án</h2>
      <ReportCustomerProjectReport
        isExporting={isExporting}
        layoutMode={layoutMode}
        onDrilldown={capabilities.can("report.drill_down") ? onOpen : undefined}
        onExport={capabilities.can("report.export") ? () => { onRequestExport?.("Customer", query); } : undefined}
        onRetry={() => { void customerProject.retry(); }}
        state={customerProject.state}
      />
    </section>
  ) : null;
};

const ReportSlaTimelineRegion: React.FC<Pick<IReportPhase2PanelProps, "query" | "options" | "services" | "onRequestExport" | "isExporting"> & {
  readonly capabilities: Pick<IReportRuntimeAccess, "can">;
  readonly layoutMode: ReportPhase2LayoutMode;
}> = ({ query, options, services, capabilities, layoutMode, isExporting, onRequestExport }) => {
  const slaTimeline = useReportSlaTimelineVM({ service: services.slaTimeline, query, options });
  return capabilities.can("report.sla_timeline.view") ? (
    <section className={styles.region} data-report-region="sla-timeline" aria-labelledby="report-sla-timeline-title">
      <h2 className={styles.heading} id="report-sla-timeline-title">Diễn biến SLA</h2>
      <ReportSlaTimelineReport isExporting={isExporting} layoutMode={layoutMode} onExport={capabilities.can("report.export") ? () => { onRequestExport?.("SLA", query); } : undefined} onRetry={() => { void slaTimeline.retry(); }} state={slaTimeline.state} />
    </section>
  ) : null;
};

export const ReportPhase2Panel = React.forwardRef<IReportPhase2PanelHandle, IReportPhase2PanelProps>(({
  query,
  options,
  services,
  capabilities,
  isExporting,
  onOpenTicket,
  onRequestExport,
  metricSelection,
  viewportWidth,
  drilldownState,
  slaRiskState,
}, ref) => {
  const reportCapabilities = capabilities || { can: () => true };
  const drilldownRef = React.useRef<IReportPhase2PanelHandle>(null);
  const openNonMetric = React.useCallback((population: ReportDrilldownPopulation): void => {
    if (!reportCapabilities.can("report.drill_down")) return;
    void drilldownRef.current?.open(population);
  }, [reportCapabilities]);
  const openWorkloadEngineer = React.useCallback((_workloadQuery: IReportQuery, population: ReportDrilldownPopulation): void => {
    openNonMetric(population);
  }, [openNonMetric]);
  const openMetric = React.useCallback((metric: ReportMetricKey): Promise<void> => {
    return drilldownRef.current?.openMetric(metric) || Promise.resolve();
  }, []);
  const open = React.useCallback((population: ReportDrilldownPopulation): Promise<void> => {
    return drilldownRef.current?.open(population) || Promise.resolve();
  }, []);
  const layoutMode = getReportPhase2LayoutMode(useViewportWidth(viewportWidth));
  const openCustomerProject = React.useCallback((row: IReportCustomerProjectMetrics): void => {
    if (!row.customerCode && !row.projectCode) return;
    openNonMetric({
      kind: "CustomerProject",
      ...(row.customerCode ? { customerCode: row.customerCode } : {}),
      ...(row.projectCode ? { projectCode: row.projectCode } : {}),
    });
  }, [openNonMetric]);

  React.useImperativeHandle(ref, () => ({ openMetric, open }), [open, openMetric]);
  React.useEffect(() => {
    if (metricSelection) {
      void openMetric(metricSelection);
    }
  }, [metricSelection, openMetric]);

  return (
    <section
      aria-label="Chi tiết báo cáo"
      className={styles.panel}
      data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}
      data-layout-mode={layoutMode}
      data-report-region="phase2"
    >
      {(reportCapabilities.can("report.drill_down") || reportCapabilities.can("report.sla_risk.view")) && (
        <ReportDrilldownAndSlaRiskRegion ref={drilldownRef} capabilities={reportCapabilities} drilldownState={drilldownState} layoutMode={layoutMode} onOpenTicket={onOpenTicket} options={options} query={query} services={services} slaRiskState={slaRiskState} />
      )}
      {reportCapabilities.can("report.workload.view") && <ReportWorkloadRegion capabilities={reportCapabilities} isExporting={isExporting} layoutMode={layoutMode} onOpenEngineer={openWorkloadEngineer} onRequestExport={onRequestExport} options={options} query={query} services={services} />}
      {reportCapabilities.can("report.customer_project.view") && <ReportCustomerProjectRegion capabilities={reportCapabilities} isExporting={isExporting} layoutMode={layoutMode} onOpen={openCustomerProject} onRequestExport={onRequestExport} options={options} query={query} services={services} />}
      {reportCapabilities.can("report.sla_timeline.view") && <ReportSlaTimelineRegion capabilities={reportCapabilities} isExporting={isExporting} layoutMode={layoutMode} onRequestExport={onRequestExport} options={options} query={query} services={services} />}
    </section>
  );
});

ReportPhase2Panel.displayName = "ReportPhase2Panel";

export default ReportPhase2Panel;
