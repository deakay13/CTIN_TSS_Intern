import * as React from "react";
import { Panel, PanelType } from "@fluentui/react";

import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportCustomerProjectMetrics, ReportDrilldownPopulation, ReportMetricKey } from "../../domain/models/ReportDetailModels";
import type { IReportQuery } from "../../domain/models/ReportQuery";
import ReportQueryService from "../../services/ReportQueryService";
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
import { ReportSectionHeader } from "./ReportSectionHeader";
import ReportSlaRiskWidget from "./ReportSlaRiskWidget";
import ReportSlaTimelineReport from "./ReportSlaTimelineReport";
import ReportWorkloadReport from "./ReportWorkloadReport";
import styles from "../../styles/ReportPhase2.module.scss";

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

const useDeferredReportOnVisible = (
  state: { readonly kind: string },
  query: IReportQuery,
  load: () => Promise<void>,
): React.RefObject<HTMLElement> => {
  const targetRef = React.useRef<HTMLElement>(null);
  const loadedQueryRef = React.useRef<string>();
  const queryKey = JSON.stringify(new ReportQueryService().normalize(query));

  React.useEffect(() => {
    if (
      state.kind !== "idle" ||
      loadedQueryRef.current === queryKey ||
      typeof IntersectionObserver === "undefined" ||
      !targetRef.current
    ) return undefined;

    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      if (loadedQueryRef.current === queryKey) return;
      loadedQueryRef.current = queryKey;
      observer.disconnect();
      void load();
    }, { rootMargin: "0px 0px 200px 0px" });
    observer.observe(targetRef.current);
    return () => observer.disconnect();
  }, [load, queryKey, state.kind]);

  return targetRef;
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
  readonly isExporting?: boolean;
  readonly onRequestExport?: (reportType: ReportType, query: IReportQuery) => void;
}

const ReportDrilldownAndSlaRiskRegion = React.forwardRef<IReportPhase2PanelHandle, IReportDrilldownAndSlaRiskRegionProps>(({
  query, options, services, capabilities, layoutMode, onOpenTicket, drilldownState, slaRiskState, isExporting, onRequestExport,
}, ref) => {
  const canDrilldown = capabilities.can("report.drill_down");
  const canSlaRisk = capabilities.can("report.sla_risk.view");
  const vm = useReportDrilldownVM({ query, options, services, loadSlaRisk: canSlaRisk });
  const [selectedMetric, setSelectedMetric] = React.useState<ReportMetricKey | undefined>();
  const openMetric = React.useCallback(async (metric: ReportMetricKey): Promise<void> => {
    if (!canDrilldown) return;
    setSelectedMetric(metric);
    await vm.open({ kind: "Metric", metric });
  }, [canDrilldown, vm.open]);
  const open = React.useCallback(async (population: ReportDrilldownPopulation): Promise<void> => {
    if (!canDrilldown) return;
    if (population.kind === "Metric") {
      await openMetric(population.metric);
      return;
    }
    setSelectedMetric(undefined);
    await vm.open(population);
  }, [canDrilldown, openMetric, vm.open]);
  React.useImperativeHandle(ref, () => ({ openMetric, open }), [open, openMetric]);
  const activeDrilldownState = drilldownState || vm.state;
  const activeSlaRiskState = slaRiskState || vm.slaRiskState;
  return <>
    {canDrilldown && (
      <Panel
        isOpen={activeDrilldownState.kind !== "closed"}
        onDismiss={vm.close}
        headerText={
          activeDrilldownState.kind !== "closed" && activeDrilldownState.population.kind === "WorkloadEngineer" && activeDrilldownState.population.assigneeName
            ? `Danh sách phiếu của ${activeDrilldownState.population.assigneeName}`
            : "Danh sách phiếu"
        }
        type={PanelType.large}
        isLightDismiss={true}
        styles={{
          navigation: {
            borderBottom: "1px solid #e2e8f0",
          },
          content: {
            paddingTop: "20px",
          },
        }}
      >
        {selectedMetric && (
          <p className={styles.contextSummary}>
            <strong>Nguồn chỉ số: {REPORT_METRIC_LABELS[selectedMetric]}.</strong>
          </p>
        )}
        <ReportDrilldownList
          canPrevious={vm.canPrevious}
          currentPage={vm.currentPage}
          layoutMode={layoutMode}
          onNext={() => { void vm.next(); }}
          onOpenTicket={onOpenTicket}
          onPrevious={() => { void vm.previous(); }}
          onPageSizeChange={(nextPageSize) => { void vm.setPageSize(nextPageSize); }}
          onRetry={() => { void vm.retry(); }}
          pageSize={vm.pageSize}
          state={activeDrilldownState}
        />
      </Panel>
    )}
    {canSlaRisk && (
      <section className={styles.region} data-report-region="sla-risk" aria-labelledby="report-sla-risk-title">
        <ReportSectionHeader
          isExporting={isExporting}
          onExport={capabilities.can("report.export") ? () => { onRequestExport?.("SlaRisk", query); } : undefined}
          title="Nguy cơ vi phạm SLA"
          titleId="report-sla-risk-title"
          subtitle="Danh sách các phiếu sắp tới hạn hoặc đã quá hạn SLA."
        />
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
      <ReportSectionHeader
        isExporting={isExporting}
        onExport={capabilities.can("report.export") ? () => { onRequestExport?.("Workload", query); } : undefined}
        title="Khối lượng công việc"
        titleId="report-workload-title"
        subtitle="Phân bổ số lượng phiếu theo kỹ thuật viên."
      />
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
  const sectionRef = useDeferredReportOnVisible(customerProject.state, query, customerProject.load);
  return capabilities.can("report.customer_project.view") ? (
    <section ref={sectionRef} className={styles.region} data-report-region="customer-project" aria-labelledby="report-customer-project-title">
      <ReportSectionHeader
        isExporting={isExporting}
        onExport={capabilities.can("report.export") ? () => { onRequestExport?.("Customer", query); } : undefined}
        title="Khách hàng và dự án"
        titleId="report-customer-project-title"
        subtitle="Thống kê số lượng phiếu theo từng khách hàng và dự án."
      />
      <ReportCustomerProjectReport
        isExporting={isExporting}
        layoutMode={layoutMode}
        onDrilldown={capabilities.can("report.drill_down") ? onOpen : undefined}
        onExport={capabilities.can("report.export") ? () => { onRequestExport?.("Customer", query); } : undefined}
        onLoad={() => { void customerProject.load(); }}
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
  const sectionRef = useDeferredReportOnVisible(slaTimeline.state, query, slaTimeline.load);
  const onExport = capabilities.can("report.export") ? () => { onRequestExport?.("SLA", query); } : undefined;
  return capabilities.can("report.sla_timeline.view") ? (
    <section ref={sectionRef} className={styles.region} data-report-region="sla-timeline" aria-labelledby="report-sla-timeline-title">
      <ReportSlaTimelineReport isExporting={isExporting} layoutMode={layoutMode} onExport={onExport} onLoad={() => { void slaTimeline.load(); }} onRetry={() => { void slaTimeline.retry(); }} state={slaTimeline.state} />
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
    // eslint-disable-next-line no-console
    console.info("[TSS_REP_PANEL_OPEN_WORKLOAD_ENGINEER]", JSON.stringify({
      timestamp: new Date().toISOString(),
      population,
    }, null, 2));
    openNonMetric(population);
  }, [openNonMetric]);
  const openMetric = React.useCallback((metric: ReportMetricKey): Promise<void> => {
    // eslint-disable-next-line no-console
    console.info("[TSS_REP_PANEL_OPEN_METRIC]", JSON.stringify({
      timestamp: new Date().toISOString(),
      metric,
      label: REPORT_METRIC_LABELS[metric],
    }, null, 2));
    return drilldownRef.current?.openMetric(metric) || Promise.resolve();
  }, []);
  const open = React.useCallback((population: ReportDrilldownPopulation): Promise<void> => {
    return drilldownRef.current?.open(population) || Promise.resolve();
  }, []);
  const layoutMode = getReportPhase2LayoutMode(useViewportWidth(viewportWidth));
  const openCustomerProject = React.useCallback((row: IReportCustomerProjectMetrics): void => {
    if (!row.customerCode && !row.projectCode) return;
    const targetPopulation: ReportDrilldownPopulation = {
      kind: "CustomerProject",
      ...(row.customerCode ? { customerCode: row.customerCode } : {}),
      ...(row.projectCode ? { projectCode: row.projectCode } : {}),
    };
    // eslint-disable-next-line no-console
    console.info("[TSS_REP_PANEL_OPEN_CUSTOMER_PROJECT]", JSON.stringify({
      timestamp: new Date().toISOString(),
      rowCustomerCode: row.customerCode,
      rowProjectCode: row.projectCode,
      rowTicketVolume: row.ticketVolume,
      dispatchedPopulation: targetPopulation,
    }, null, 2));
    openNonMetric(targetPopulation);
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
        <ReportDrilldownAndSlaRiskRegion ref={drilldownRef} capabilities={reportCapabilities} drilldownState={drilldownState} isExporting={isExporting} layoutMode={layoutMode} onOpenTicket={onOpenTicket} onRequestExport={onRequestExport} options={options} query={query} services={services} slaRiskState={slaRiskState} />
      )}
      {reportCapabilities.can("report.workload.view") && <ReportWorkloadRegion capabilities={reportCapabilities} isExporting={isExporting} layoutMode={layoutMode} onOpenEngineer={openWorkloadEngineer} onRequestExport={onRequestExport} options={options} query={query} services={services} />}
      {reportCapabilities.can("report.customer_project.view") && <ReportCustomerProjectRegion capabilities={reportCapabilities} isExporting={isExporting} layoutMode={layoutMode} onOpen={openCustomerProject} onRequestExport={onRequestExport} options={options} query={query} services={services} />}
      {reportCapabilities.can("report.sla_timeline.view") && <ReportSlaTimelineRegion capabilities={reportCapabilities} isExporting={isExporting} layoutMode={layoutMode} onRequestExport={onRequestExport} options={options} query={query} services={services} />}
    </section>
  );
});

ReportPhase2Panel.displayName = "ReportPhase2Panel";

export default ReportPhase2Panel;
