import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
} from "@fluentui/react";
import { saveAs } from "file-saver";
import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { formatSupportDataAccessMessage, isSupportDataAccessError } from "@features/supportCore";

import ReportBuildStatus from "../components/ReportBuildStatus";
import ReportEmptyState from "../components/ReportEmptyState";
import ReportFilterPanel from "../components/ReportFilterPanel";
import ReportKpiGrid from "../components/ReportKpiGrid";
import ReportKpiGridSkeleton from "../components/ReportKpiGridSkeleton";
import ReportDataQualityNotice from "../components/ReportDataQualityNotice";
import ReportRebuildAction from "../components/ReportRebuildAction";
import ReportBackToTopButton from "../components/ReportBackToTopButton";
import ReportPhase2Panel, {
  type IReportPhase2PanelHandle,
} from "../components/phase2/ReportPhase2Panel";
import ReportPhase2Skeleton from "../components/phase2/ReportPhase2Skeleton";
import ReportPhase3Actions, {
  type IReportPhase3ActionsHandle,
} from "../components/phase3/ReportPhase3Actions";
import type { IReportExportArtifact } from "../domain/models/ReportExport";
import type { ReportMetricKey } from "../domain/models/ReportDetailModels";
import type { IReportDateRange, IReportQuery } from "../domain/models/ReportQuery";
import type { IReportSavedViewAccess, ReportType } from "../domain/models/ReportSavedView";
import ReportTicketNavigationPolicy from "../domain/policies/ReportTicketNavigationPolicy";
import type { IReportServices } from "../services/ReportServiceBundle";
import {
  createUnavailableReportRuntimeAccess,
  type IReportRuntimeAccess,
} from "../services/ReportServiceBundle";
import {
  useReportDashboardVM,
  type IReportDashboardVM,
} from "../viewmodels/useReportDashboardVM";

import styles from "../styles/ReportDashboardPage.module.scss";

const ticketNavigationPolicy = new ReportTicketNavigationPolicy();

export interface IReportDashboardPageProps {
  readonly services: IReportServices;
  readonly access: IReportSavedViewAccess;
  readonly capabilities?: IReportRuntimeAccess;
  readonly buildOwnerEmail: string;
  readonly now?: () => Date;
}

export interface IReportDashboardViewProps {
  readonly vm: IReportDashboardVM;
  readonly phase2?: React.ReactNode;
  readonly phase3?: React.ReactNode;
  readonly canViewKpi?: boolean;
  readonly canOpenSavedViews?: boolean;
  readonly canExport?: boolean;
  onOpenSavedViews?(): void;
  onOpenExport?(): void;
  onMetricSelect?(metric: ReportMetricKey): void;
}

const pad = (value: number): string => String(value).padStart(2, "0");
const UTC_PLUS_SEVEN_MS = 7 * 60 * 60 * 1000;

const formatReportDate = (value: string): string | undefined => {
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return undefined;
  const local = new Date(instant + UTC_PLUS_SEVEN_MS);
  return `${pad(local.getUTCDate())}/${pad(local.getUTCMonth() + 1)}/${local.getUTCFullYear()}`;
};

const formatAppliedPeriod = (dateRange: IReportDateRange): string => {
  const from = formatReportDate(dateRange.fromInclusive);
  const toInstant = Date.parse(dateRange.toExclusive);
  if (!from || !Number.isFinite(toInstant)) return "Kỳ báo cáo đã áp dụng";

  const localTo = new Date(toInstant + UTC_PLUS_SEVEN_MS);
  const isExactLocalMidnight = localTo.getUTCHours() === 0 &&
    localTo.getUTCMinutes() === 0 && localTo.getUTCSeconds() === 0;
  const currentLocal = new Date(Date.now() + UTC_PLUS_SEVEN_MS);
  const isCurrentLocalDay = localTo.getUTCFullYear() === currentLocal.getUTCFullYear() &&
    localTo.getUTCMonth() === currentLocal.getUTCMonth() &&
    localTo.getUTCDate() === currentLocal.getUTCDate();
  const displayedTo = formatReportDate(new Date(
    isExactLocalMidnight && !isCurrentLocalDay ? toInstant - 1 : toInstant,
  ).toISOString());

  return displayedTo ? `Từ ${from} đến ${displayedTo}` : "Kỳ báo cáo đã áp dụng";
};

const formatGeneratedAt = (value: string): string => {
  const utc = new Date(value);
  if (!Number.isFinite(utc.getTime())) return value;
  const local = new Date(utc.getTime() + (7 * 60 * 60 * 1000));
  return `${pad(local.getUTCDate())}/${pad(local.getUTCMonth() + 1)}/${local.getUTCFullYear()} ` +
    `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
};

const errorMessage = (error: string | undefined): string => {
  if (!error) return "Không thể cập nhật báo cáo. Vui lòng thử lại.";
  if (isSupportDataAccessError(error)) return formatSupportDataAccessMessage("Tổng quan & Báo cáo");
  if (error === "REPORT_WORK_BUDGET_EXCEEDED") {
    return "Khối lượng dữ liệu vượt giới hạn an toàn. Vui lòng thử lại sau.";
  }
  if (error === "REPORT_REBUILD_FAILED") {
    return "Không thể tính báo cáo. Vui lòng thử lại.";
  }
  if (error === "REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED") {
    return "Số phiếu có dữ liệu không hợp lệ vượt giới hạn an toàn. Vui lòng thử lại hoặc liên hệ quản trị hệ thống.";
  }
  if (error === "CACHE_INVALID") {
    return "Dữ liệu báo cáo đã lưu không hợp lệ. Vui lòng tính báo cáo.";
  }
  if (error === "REPORT_CACHE_RELOAD_MISSING") {
    return "Chưa tìm thấy kết quả của lượt tính hiện tại. Vui lòng thử lại sau.";
  }
  if ([
    "REPORT_BUDGET_COUNT_INVALID",
    "REPORT_RELATED_BUDGET_EXCEEDED",
    "REPORT_TICKET_BUDGET_EXCEEDED",
    "REPORT_TIMEOUT",
  ].indexOf(error) >= 0) {
    return "Khối lượng dữ liệu vượt giới hạn an toàn. Vui lòng thử lại sau.";
  }
  if ([
    "REPORT_QUERY_INVALID",
    "REPORT_FILTER_UNSUPPORTED",
    "REPORT_QUERY_FUTURE_CUTOFF",
  ].indexOf(error) >= 0) {
    return "Kỳ báo cáo không hợp lệ. Vui lòng tải lại trang và thử lại.";
  }
  if ([
    "REPORT_CUTOFF_STATE_MISSING",
    "REPORT_METRIC_INPUT_INVALID",
    "REPORT_SLA_HISTORY_MISSING",
    "REPORT_STATE_CHAIN_INVALID",
    "REPORT_STATE_SCHEMA_INVALID",
    "REPORT_SOURCE_REQUEST_INVALID",
    "REPORT_TICKET_SLA_DUPLICATE",
  ].indexOf(error) >= 0) {
    return "Dữ liệu nguồn chưa đầy đủ để tính báo cáo. Vui lòng liên hệ quản trị hệ thống.";
  }
  return "Không thể cập nhật báo cáo. Vui lòng thử lại.";
};

export const ReportDashboardView: React.FC<IReportDashboardViewProps> = ({
  vm,
  phase2,
  phase3,
  canViewKpi = true,
  canOpenSavedViews = false,
  canExport = false,
  onOpenSavedViews,
  onOpenExport,
  onMetricSelect,
}) => {
  const isBuilding = vm.state === "calculating";
  const isMobile = useIsMobile(768);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = React.useState(false);

  const filter = vm.draftQuery.filter;
  const activeFilterCount =
    filter.customerCodes.length +
    filter.projectCodes.length +
    filter.regionKeys.length +
    filter.teamKeys.length +
    filter.assigneeEmails.length +
    filter.ticketTypeKeys.length +
    filter.severityKeys.length +
    filter.statusKeys.length +
    filter.slaStatusKeys.length;

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "dashboard:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      intent: "primary",
      disabled: !vm.canRebuild || isBuilding,
      loading: isBuilding,
      onInvoke: vm.rebuild,
      ariaLabel: "Làm mới báo cáo",
    },
    {
      id: "dashboard:filter",
      label: "Bộ lọc",
      iconName: "Filter",
      onInvoke: () => setIsFilterPanelOpen(true),
      ariaLabel: "Mở bộ lọc báo cáo",
      badgeText: activeFilterCount > 0 ? activeFilterCount : undefined,
    },
    {
      id: "dashboard:saved-views",
      label: "Bộ lọc đã lưu",
      iconName: "FavoriteStar",
      visible: canOpenSavedViews,
      onInvoke: () => onOpenSavedViews?.(),
      ariaLabel: "Mở bộ lọc đã lưu",
    },
    {
      id: "dashboard:export",
      label: "Xuất báo cáo",
      iconName: "Download",
      visible: canExport,
      onInvoke: () => onOpenExport?.(),
      ariaLabel: "Mở chức năng xuất báo cáo",
    },
  ], [activeFilterCount, canExport, canOpenSavedViews, isBuilding, onOpenExport, onOpenSavedViews, vm.canRebuild, vm.rebuild]);
  useRegisterMobileActions("dashboard", mobileActions);

  return (
    <>
      <section className={styles.page} aria-labelledby="report-dashboard-title">
      <header className={styles.unifiedHeaderCard}>
        <div className={styles.headerRow}>
          <div>
            <h1 id="report-dashboard-title">Tổng quan & Báo cáo</h1>
            <p className={styles.description}>
              Tổng hợp và phân tích toàn bộ số liệu thống kê chi tiết theo kỳ báo cáo và các điều kiện bộ lọc đã áp dụng.
            </p>
          </div>
          {!isMobile && <div className={styles.headerActions}>
            <DefaultButton
              aria-controls="report-filter-panel"
              aria-expanded={isFilterPanelOpen}
              className={styles.filterTriggerButton}
              iconProps={{ iconName: "Filter" }}
              onClick={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
              text="Bộ lọc"
              onRenderText={() => (
                <>
                  <span>Bộ lọc</span>
                  {activeFilterCount > 0 && (
                    <span className={styles.buttonBadge}>{activeFilterCount}</span>
                  )}
                </>
              )}
            />
            {phase3 && (
              <section
                aria-label="Thao tác bộ lọc và xuất báo cáo"
                className={styles.phase3ActionShell}
                data-report-shell-region="phase3"
              >
                {phase3}
              </section>
            )}
            <ReportRebuildAction
              canCancel={vm.canCancel}
              canRebuild={vm.canRebuild}
              onRebuild={() => { void vm.rebuild(); }}
              onCancel={vm.cancel}
            />
          </div>}
        </div>

        <div className={styles.toolbarRow} data-layout="responsive-toolbar">
          <div className={styles.period}>
            <span>Kỳ báo cáo</span>
            <strong>{formatAppliedPeriod(vm.displayedQuery.dateRange)}</strong>
            {vm.generatedAt && (
              <span className={styles.timestampBadge} data-report-timestamp="true">
                <Icon iconName="Clock" className={styles.timestampIcon} aria-hidden="true" />
                Số liệu chốt lúc: {formatGeneratedAt(vm.generatedAt)}
              </span>
            )}
          </div>
          <ReportBuildStatus state={vm.state} />
        </div>
      </header>

      {isMobile && phase3 && (
        <div aria-hidden="true" className={styles.mobilePhase3Host}>
          {phase3}
        </div>
      )}

      {isBuilding && !vm.metrics && canViewKpi && (
        <ReportKpiGridSkeleton />
      )}

      {vm.state === "stale" && (
        <MessageBar messageBarType={MessageBarType.warning}>
          <strong>Kết quả gần nhất có thể đã cũ.</strong>{" "}
          {vm.generatedAt && `Lần cập nhật thành công gần nhất: ${formatGeneratedAt(vm.generatedAt)}.`}{" "}
          {errorMessage(vm.error)}
        </MessageBar>
      )}

      {vm.state === "error" && (
        <MessageBar
          messageBarType={MessageBarType.error}
          isMultiline={false}
          className={styles.errorMessageBar}
          actions={
            <DefaultButton
              className={styles.retryAction}
              iconProps={{ iconName: "Refresh" }}
              text="Thử lại"
              onClick={() => { void vm.retryInitialLoad(); }}
            />
          }
        >
          Không thể tải báo cáo. {errorMessage(vm.error)}
        </MessageBar>
      )}

      {vm.state === "empty" && (
        <ReportEmptyState />
      )}

      {vm.state === "loading" && !vm.metrics && canViewKpi && (
        <ReportKpiGridSkeleton />
      )}

      {vm.metrics && <ReportDataQualityNotice dataQuality={vm.dataQuality} />}

      {vm.metrics && canViewKpi && <ReportKpiGrid metrics={vm.metrics} onMetricSelect={onMetricSelect} />}

      {phase2 !== undefined && vm.state !== "empty" && (
        <div className={styles.reportRegions}>
          <section
            aria-label="Khu vực báo cáo chi tiết"
            className={styles.reportRegion}
            data-report-shell-region="phase2"
          >
            {phase2}
          </section>
        </div>
      )}

      <ReportBackToTopButton />
      </section>

      <ReportFilterPanel
        vm={vm}
        isOpen={isFilterPanelOpen}
        onDismiss={() => setIsFilterPanelOpen(false)}
      />
    </>
  );
};

interface IPhase3Selection {
  readonly displayedQueryIdentity: IReportQuery;
  readonly query: IReportQuery;
  readonly reportType: ReportType;
}

export const ReportDashboardPage: React.FC<IReportDashboardPageProps> = (props) => {
  const capabilities = props.capabilities || createUnavailableReportRuntimeAccess(props.access.principalEmail);
  const isMobile = useIsMobile(768);
  const canViewKpi = capabilities.can("report.kpi.view");
  const canLoadData = canViewKpi ||
    capabilities.can("report.sla_risk.view") ||
    capabilities.can("report.workload.view") ||
    capabilities.can("report.customer_project.view") ||
    capabilities.can("report.sla_timeline.view");

  const vm = useReportDashboardVM({
    ...props,
    canLoadData,
  });
  const navigate = useNavigate();
  const phase2Ref = React.useRef<IReportPhase2PanelHandle>(null);
  const phase3ActionsRef = React.useRef<IReportPhase3ActionsHandle>(null);
  const phase3FocusRef = React.useRef<HTMLDivElement>(null);
  const [phase3Selection, setPhase3Selection] = React.useState<IPhase3Selection>({
    displayedQueryIdentity: vm.displayedQuery,
    query: vm.displayedQuery,
    reportType: "Dashboard",
  });
  const [exportFocusVersion, setExportFocusVersion] = React.useState(0);
  const [isExporting, setIsExporting] = React.useState(false);
  const effectivePhase3Selection: IPhase3Selection =
    phase3Selection.displayedQueryIdentity === vm.displayedQuery
      ? phase3Selection
      : {
        displayedQueryIdentity: vm.displayedQuery,
        query: vm.displayedQuery,
        reportType: "Dashboard",
      };

  React.useEffect(() => {
    if (phase3Selection.displayedQueryIdentity === vm.displayedQuery) return;
    setPhase3Selection({
      displayedQueryIdentity: vm.displayedQuery,
      query: vm.displayedQuery,
      reportType: "Dashboard",
    });
  }, [phase3Selection.displayedQueryIdentity, vm.displayedQuery]);

  React.useEffect(() => {
    if (exportFocusVersion > 0) phase3FocusRef.current?.focus({ preventScroll: true });
  }, [exportFocusVersion]);

  const openMetric = React.useCallback((metric: ReportMetricKey): void => {
    if (!capabilities.can("report.drill_down")) return;
    void phase2Ref.current?.openMetric(metric);
  }, [capabilities]);
  const openTicket = React.useCallback((ticketId: number): void => {
    const path = ticketNavigationPolicy.path(ticketId);
    if (path) navigate(path);
  }, [navigate]);
  const requestExport = React.useCallback((reportType: ReportType, exportQuery: IReportQuery): void => {
    setPhase3Selection({ displayedQueryIdentity: vm.displayedQuery, query: exportQuery, reportType });
    setExportFocusVersion((version) => version + 1);
  }, [vm.displayedQuery]);
  const restore = React.useCallback((restoredQuery: IReportQuery): void => {
    void vm.restoreAndApply(restoredQuery);
  }, [vm.restoreAndApply]);
  const download = React.useCallback((artifact: IReportExportArtifact): void => {
    saveAs(new Blob([artifact.bytes], { type: artifact.mimeType }), artifact.fileName);
  }, []);

  if (!vm.options) {
    return (
      <ReportDashboardView
        vm={vm}
        canViewKpi={canViewKpi}
        phase2={<ReportPhase2Skeleton />}
      />
    );
  }

  const phase2 = (
    <ReportPhase2Panel
      capabilities={capabilities}
      isExporting={isExporting}
      onOpenTicket={openTicket}
      onRequestExport={requestExport}
      options={vm.options}
      query={vm.displayedQuery}
      ref={phase2Ref}
      services={props.services.phase2}
    />
  );
  const phase3 = (
    <div
      className={styles.phase3FocusShell}
      data-export-focus={exportFocusVersion > 0}
      ref={phase3FocusRef}
      tabIndex={-1}
    >
      <ReportPhase3Actions
        access={props.access}
        autoPrepareToken={exportFocusVersion}
        canExport={capabilities.can("report.export")}
        capabilities={capabilities}
        exportQuery={effectivePhase3Selection.query}
        onDownload={download}
        onExportBusyChange={setIsExporting}
        onRestore={restore}
        options={vm.options}
        reportType={effectivePhase3Selection.reportType}
        savedViewsQuery={vm.appliedQuery}
        services={props.services.phase3}
        showTriggerButtons={!isMobile}
        ref={phase3ActionsRef}
      />
    </div>
  );
  return <ReportDashboardView
    vm={vm}
    canViewKpi={canViewKpi}
    canOpenSavedViews={true}
    canExport={capabilities.can("report.export") && canViewKpi}
    phase2={phase2}
    phase3={phase3}
    onOpenSavedViews={() => phase3ActionsRef.current?.openSavedViews()}
    onOpenExport={() => phase3ActionsRef.current?.openExport()}
    onMetricSelect={canViewKpi && capabilities.can("report.drill_down")
      ? openMetric
      : undefined}
  />;
};

export default ReportDashboardPage;
