import * as React from "react";
import { Icon, Panel, PanelType } from "@fluentui/react";

import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type {
  IReportCustomerProjectMetrics,
  IReportWorkloadRow,
  ReportDrilldownPopulation,
  ReportMetricKey,
} from "../../domain/models/ReportDetailModels";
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
import { ReportSectionHeader } from "./ReportSectionHeader";
import ReportSlaRiskWidget from "./ReportSlaRiskWidget";
import ReportSlaTimelineReport from "./ReportSlaTimelineReport";
import ReportWorkloadReport from "./ReportWorkloadReport";
import ReportBentoHub from "../bento/ReportBentoHub";
import styles from "../../styles/ReportPhase2.module.scss";

export type { IReportPhase2Services } from "../../services/createReportPhase2Services";

export interface IReportPhase2PanelProps {
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly services: IReportPhase2Services;
  readonly capabilities?: Pick<IReportRuntimeAccess, "can">;
  readonly isExporting?: boolean;
  readonly unassignedCount?: number;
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

export type Phase2TabKey = "sla-risk" | "workload" | "customer-project" | "sla-timeline";

interface IPhase2TabDefinition {
  readonly key: Phase2TabKey;
  readonly label: string;
  readonly iconName: string;
  readonly capability: "report.sla_risk.view" | "report.workload.view" | "report.customer_project.view" | "report.sla_timeline.view";
}

const PHASE2_TABS: readonly IPhase2TabDefinition[] = [
  { key: "sla-risk", label: "Rủi ro SLA", iconName: "IncidentTriangle", capability: "report.sla_risk.view" },
  { key: "workload", label: "Khối lượng công việc", iconName: "People", capability: "report.workload.view" },
  { key: "customer-project", label: "Khách hàng & Dự án", iconName: "CityNext", capability: "report.customer_project.view" },
  { key: "sla-timeline", label: "Diễn biến SLA", iconName: "TimelineProgress", capability: "report.sla_timeline.view" },
];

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

export const ReportPhase2Panel = React.forwardRef<IReportPhase2PanelHandle, IReportPhase2PanelProps>(({
  query,
  options,
  services,
  capabilities,
  isExporting,
  unassignedCount,
  onOpenTicket,
  onRequestExport,
  metricSelection,
  viewportWidth,
  drilldownState,
  slaRiskState,
}, ref) => {
  const reportCapabilities = capabilities || { can: () => true };
  const layoutMode = getReportPhase2LayoutMode(useViewportWidth(viewportWidth));

  const canDrilldown = reportCapabilities.can("report.drill_down");
  const canSlaRisk = reportCapabilities.can("report.sla_risk.view");
  const canWorkload = reportCapabilities.can("report.workload.view");
  const canCustomerProject = reportCapabilities.can("report.customer_project.view");
  const canSlaTimeline = reportCapabilities.can("report.sla_timeline.view");

  // Tab state
  const visibleTabs = React.useMemo(() => {
    return PHASE2_TABS.filter((t) => reportCapabilities.can(t.capability));
  }, [reportCapabilities]);

  const [activeTab, setActiveTab] = React.useState<Phase2TabKey>(() => {
    return visibleTabs[0]?.key || "sla-risk";
  });

  // Ensure activeTab is valid among visible tabs
  React.useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.key === activeTab)) {
      setActiveTab(visibleTabs[0].key);
    }
  }, [activeTab, visibleTabs]);

  const tabsContainerRef = React.useRef<HTMLDivElement>(null);

  // Drilldown VM
  const drilldownVm = useReportDrilldownVM({
    query,
    options,
    services,
    loadSlaRisk: canSlaRisk && activeTab === "sla-risk",
  });

  const [selectedMetric, setSelectedMetric] = React.useState<ReportMetricKey | undefined>();

  const openMetric = React.useCallback(async (metric: ReportMetricKey): Promise<void> => {
    if (!canDrilldown) return;
    setSelectedMetric(metric);
    await drilldownVm.open({ kind: "Metric", metric });
  }, [canDrilldown, drilldownVm.open]);

  const open = React.useCallback(async (population: ReportDrilldownPopulation): Promise<void> => {
    if (!canDrilldown) return;
    if (population.kind === "Metric") {
      await openMetric(population.metric);
      return;
    }
    setSelectedMetric(undefined);
    await drilldownVm.open(population);
  }, [canDrilldown, openMetric, drilldownVm.open]);

  React.useImperativeHandle(ref, () => ({ openMetric, open }), [open, openMetric]);

  React.useEffect(() => {
    if (metricSelection) {
      void openMetric(metricSelection);
    }
  }, [metricSelection, openMetric]);

  const openWorkloadEngineer = React.useCallback((_workloadQuery: IReportQuery, population: ReportDrilldownPopulation): void => {
    void open(population);
  }, [open]);

  // Workload VM
  const workload = useReportWorkloadVM({
    service: services.workload,
    enabled: canWorkload,
    query,
    options,
    onOpenEngineer: openWorkloadEngineer,
  });

  // Customer/Project VM
  const customerProject = useReportCustomerProjectVM({
    service: services.customerProject,
    query,
    options,
  });
  React.useEffect(() => {
    if (canCustomerProject && customerProject.state.kind === "idle") void customerProject.load();
  }, [canCustomerProject, customerProject.state.kind, customerProject.load]);

  // SLA Timeline VM
  const slaTimeline = useReportSlaTimelineVM({
    service: services.slaTimeline,
    query,
    options,
  });
  React.useEffect(() => {
    if (canSlaTimeline && activeTab === "sla-timeline" && slaTimeline.state.kind === "idle") void slaTimeline.load();
  }, [canSlaTimeline, activeTab, slaTimeline.state.kind, slaTimeline.load]);

  const openCustomerProject = React.useCallback((row: IReportCustomerProjectMetrics): void => {
    if (!row.isOutOfScope && !row.customerCode && !row.projectCode) return;
    const targetPopulation: ReportDrilldownPopulation = {
      kind: "CustomerProject",
      ...(row.isOutOfScope ? { isOutOfScope: true } : {}),
      ...(row.customerCode ? { customerCode: row.customerCode } : {}),
      ...(row.projectCode ? { projectCode: row.projectCode } : {}),
    };
    void open(targetPopulation);
  }, [open]);

  const handleSelectTabFromBento = React.useCallback((tabKey: "workload" | "customer-project") => {
    setActiveTab(tabKey);
    tabsContainerRef.current?.scrollIntoView({ block: "start" });
    tabsContainerRef.current?.querySelector<HTMLButtonElement>(`#tab-${tabKey}`)?.focus();
  }, []);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (visibleTabs.length === 0) return;
    const currentIndex = visibleTabs.findIndex((t) => `tab-${t.key}` === (event.target as HTMLElement).id);
    if (currentIndex < 0) return;
    let nextIndex = -1;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % visibleTabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = visibleTabs.length - 1;
    }

    if (nextIndex >= 0) {
      event.preventDefault();
      const targetTab = visibleTabs[nextIndex];
      const tabButton = tabsContainerRef.current?.querySelector<HTMLButtonElement>(`#tab-${targetTab.key}`);
      tabButton?.focus();
    }
  };

  const activeDrilldownState = drilldownState || drilldownVm.state;
  const activeSlaRiskState = slaRiskState || drilldownVm.slaRiskState;

  return (
    <section
      aria-label="Chi tiết báo cáo"
      className={styles.panel}
      data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}
      data-layout-mode={layoutMode}
      data-report-region="phase2"
    >
      {/* Drilldown Drawer Panel - always available across all views */}
      {canDrilldown && (
        <Panel
          isOpen={activeDrilldownState.kind !== "closed"}
          onDismiss={drilldownVm.close}
          headerText={
            activeDrilldownState.kind !== "closed" &&
            activeDrilldownState.population.kind === "WorkloadEngineer" &&
            activeDrilldownState.population.assigneeName
              ? `Danh sách phiếu của ${activeDrilldownState.population.assigneeName}`
              : "Danh sách phiếu"
          }
          type={PanelType.large}
          isLightDismiss={true}
          styles={{
            navigation: { borderBottom: "1px solid #e2e8f0" },
            content: { paddingTop: "20px" },
          }}
        >
          {selectedMetric && (
            <p className={styles.contextSummary}>
              <strong>Nguồn chỉ số: {REPORT_METRIC_LABELS[selectedMetric]}.</strong>
            </p>
          )}
          <ReportDrilldownList
            canPrevious={drilldownVm.canPrevious}
            currentPage={drilldownVm.currentPage}
            layoutMode={layoutMode}
            onNext={() => { void drilldownVm.next(); }}
            onOpenTicket={onOpenTicket}
            onPrevious={() => { void drilldownVm.previous(); }}
            onPageSizeChange={(nextPageSize) => { void drilldownVm.setPageSize(nextPageSize); }}
            onRetry={() => { void drilldownVm.retry(); }}
            pageSize={drilldownVm.pageSize}
            state={activeDrilldownState}
          />
        </Panel>
      )}

      {/* Bento Hub: 2 Summary Cards (Engineer Workload & Customer/Project) */}
      <ReportBentoHub
        canDrilldown={canDrilldown}
        canViewCustomerProject={canCustomerProject}
        canViewWorkload={canWorkload}
        customerProjectState={customerProject.state}
        onOpenCustomer={canDrilldown ? openCustomerProject : undefined}
        onOpenEngineer={canDrilldown ? workload.openEngineer : undefined}
        onOpenUnassigned={canDrilldown ? () => { void openMetric("unassigned"); } : undefined}
        onSelectTab={handleSelectTabFromBento}
        unassignedCount={unassignedCount}
        workloadState={workload.state}
        onRetryWorkload={() => { void workload.retry(); }}
        onRetryCustomerProject={() => { void customerProject.retry(); }}
      />

      {/* Detailed Deep-Dive Section with Accessible WAI-ARIA Tabs */}
      {visibleTabs.length > 0 && (
        <div className={styles.tabsSection} ref={tabsContainerRef}>
          <header className={styles.deepDiveHeader}>
            <h2>Phân tích chuyên sâu</h2>
            <p>Chọn báo cáo để xem chi tiết theo kỳ và bộ lọc đang áp dụng.</p>
          </header>
          <div
            aria-label="Phân tích báo cáo chi tiết"
            className={styles.tabList}
            onKeyDown={handleTabKeyDown}
            role="tablist"
          >
            {visibleTabs.map((tab) => {
              const isSelected = activeTab === tab.key;
              return (
                <button
                  aria-controls={`tabpanel-${tab.key}`}
                  aria-selected={isSelected}
                  className={`${styles.tabButton} ${isSelected ? styles.activeTab : ""}`}
                  id={`tab-${tab.key}`}
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  role="tab"
                  tabIndex={isSelected ? 0 : -1}
                  type="button"
                >
                  <Icon iconName={tab.iconName} className={styles.tabIcon} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab 1: SLA Risk */}
          {canSlaRisk && (
            <div
              aria-labelledby="tab-sla-risk"
              className={styles.tabPanel}
              hidden={activeTab !== "sla-risk"}
              id="tabpanel-sla-risk"
              role="tabpanel"
              tabIndex={0}
            >
              <section
                className={styles.region}
                data-report-region="sla-risk"
                aria-labelledby="report-sla-risk-title"
              >
                <ReportSectionHeader
                  isExporting={isExporting}
                  onExport={reportCapabilities.can("report.export")
                    ? () => { onRequestExport?.("SlaRisk", query); }
                    : undefined}
                  title="Nguy cơ vi phạm SLA"
                  titleId="report-sla-risk-title"
                  subtitle="Danh sách các phiếu sắp tới hạn hoặc đã quá hạn SLA."
                />
                <ReportSlaRiskWidget
                  layoutMode={layoutMode}
                  onOpenTicket={onOpenTicket}
                  onRetry={() => { void drilldownVm.retrySlaRisk(); }}
                  state={activeSlaRiskState}
                />
              </section>
            </div>
          )}

          {/* Tab 2: Workload */}
          {canWorkload && (
            <div
              aria-labelledby="tab-workload"
              className={styles.tabPanel}
              hidden={activeTab !== "workload"}
              id="tabpanel-workload"
              role="tabpanel"
              tabIndex={0}
            >
              <section
                className={styles.region}
                data-report-region="workload"
                aria-labelledby="report-workload-title"
              >
                <ReportSectionHeader
                  isExporting={isExporting}
                  onExport={reportCapabilities.can("report.export")
                    ? () => { onRequestExport?.("Workload", query); }
                    : undefined}
                  title="Khối lượng công việc"
                  titleId="report-workload-title"
                  subtitle="Phân bổ các phiếu phát sinh trong kỳ báo cáo theo kỹ thuật viên."
                />
                <ReportWorkloadReport
                  isExporting={isExporting}
                  layoutMode={layoutMode}
                  onExport={reportCapabilities.can("report.export")
                    ? () => { onRequestExport?.("Workload", query); }
                    : undefined}
                  onOpenEngineer={canDrilldown ? workload.openEngineer : undefined}
                  onRetry={() => { void workload.retry(); }}
                  state={workload.state}
                />
              </section>
            </div>
          )}

          {/* Tab 3: Customer & Project */}
          {canCustomerProject && (
            <div
              aria-labelledby="tab-customer-project"
              className={styles.tabPanel}
              hidden={activeTab !== "customer-project"}
              id="tabpanel-customer-project"
              role="tabpanel"
              tabIndex={0}
            >
              <section
                className={styles.region}
                data-report-region="customer-project"
                aria-labelledby="report-customer-project-title"
              >
                <ReportSectionHeader
                  isExporting={isExporting}
                  onExport={reportCapabilities.can("report.export")
                    ? () => { onRequestExport?.("Customer", query); }
                    : undefined}
                  title="Khách hàng và dự án"
                  titleId="report-customer-project-title"
                  subtitle="Thống kê các phiếu phát sinh trong kỳ báo cáo theo từng khách hàng và dự án."
                />
                <ReportCustomerProjectReport
                  isExporting={isExporting}
                  layoutMode={layoutMode}
                  onDrilldown={canDrilldown ? openCustomerProject : undefined}
                  onExport={reportCapabilities.can("report.export")
                    ? () => { onRequestExport?.("Customer", query); }
                    : undefined}
                  onLoad={() => { void customerProject.load(); }}
                  onRetry={() => { void customerProject.retry(); }}
                  state={customerProject.state}
                />
              </section>
            </div>
          )}

          {/* Tab 4: SLA Timeline */}
          {canSlaTimeline && (
            <div
              aria-labelledby="tab-sla-timeline"
              className={styles.tabPanel}
              hidden={activeTab !== "sla-timeline"}
              id="tabpanel-sla-timeline"
              role="tabpanel"
              tabIndex={0}
            >
              <section
                className={styles.region}
                data-report-region="sla-timeline"
                aria-labelledby="report-sla-timeline-title"
              >
                <ReportSlaTimelineReport
                  dateRange={query.dateRange}
                  isExporting={isExporting}
                  layoutMode={layoutMode}
                  onExport={reportCapabilities.can("report.export")
                    ? () => { onRequestExport?.("SLA", query); }
                    : undefined}
                  onLoad={() => { void slaTimeline.load(); }}
                  onRetry={() => { void slaTimeline.retry(); }}
                  state={slaTimeline.state}
                />
              </section>
            </div>
          )}
        </div>
      )}
    </section>
  );
});

ReportPhase2Panel.displayName = "ReportPhase2Panel";

export default ReportPhase2Panel;
