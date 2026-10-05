import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  PrimaryButton,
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
  readonly canExport?: boolean;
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
  const displayedTo = formatReportDate(new Date(
    isExactLocalMidnight ? toInstant - 1 : toInstant,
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

import {
  getQuickDatePresets,
  detectActivePreset,
  getCustomPeriodLabel,
  type IReportDatePresetOption,
} from "../helpers/reportDatePresets";

export const ReportDashboardView: React.FC<IReportDashboardViewProps> = ({
  vm,
  phase2,
  phase3,
  canViewKpi = true,
  canExport = false,
  onOpenExport,
  onMetricSelect,
}) => {
  const isBuilding = vm.isApplying || vm.state === "loading" || vm.state === "calculating";
  const isRefreshingResults = vm.isApplying;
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

  const quickPresets = React.useMemo(() => getQuickDatePresets(), []);
  const [selectedPreset, setSelectedPreset] = React.useState<{
    readonly key: IReportDatePresetOption["key"];
    readonly range: IReportDateRange;
  }>();
  const activePresetKey = React.useMemo(() => {
    if (selectedPreset &&
      selectedPreset.range.fromInclusive === vm.displayedQuery.dateRange.fromInclusive &&
      selectedPreset.range.toExclusive === vm.displayedQuery.dateRange.toExclusive) {
      return selectedPreset.key;
    }
    return detectActivePreset(vm.displayedQuery.dateRange);
  }, [vm.displayedQuery.dateRange, selectedPreset]);

  const handleSelectPreset = React.useCallback((preset: IReportDatePresetOption) => {
    if (!preset.getRange) {
      setIsFilterPanelOpen(true);
      return;
    }
    const range = preset.getRange();
    setSelectedPreset({ key: preset.key, range });
    vm.updateDraftFilter(vm.appliedQuery.filter);
    vm.updateDraftDateRange(range);
    void vm.apply();
  }, [vm]);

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
      id: "dashboard:export",
      label: "Xuất báo cáo",
      iconName: "Download",
      visible: canExport,
      onInvoke: () => onOpenExport?.(),
      ariaLabel: "Mở chức năng xuất báo cáo",
    },
  ], [activeFilterCount, canExport, isBuilding, onOpenExport, vm.canRebuild, vm.rebuild]);
  useRegisterMobileActions("dashboard", mobileActions);

  return (
    <>
      <section className={styles.page} aria-labelledby="report-dashboard-title">
      <header className={styles.unifiedHeaderCard}>
        <div className={styles.headerRow}>
          <div>
            <h1 id="report-dashboard-title">Tổng quan & Báo cáo</h1>
          </div>
          <div className={styles.headerActions}>
            <div className={styles.headerPresetsBar} role="group" aria-label="Chọn kỳ báo cáo nhanh">
              {quickPresets.map((preset) => {
                const isSelected = (isBuilding && selectedPreset
                  ? selectedPreset.key
                  : activePresetKey) === preset.key;
                return (
                  <button
                    aria-pressed={isSelected}
                    className={`${styles.presetChip} ${isSelected ? styles.activePreset : ""}`}
                    disabled={isBuilding}
                    key={preset.key}
                    onClick={() => handleSelectPreset(preset)}
                    type="button"
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {!isMobile && <DefaultButton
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
            />}
            {phase3 && (
              <section
                aria-labelledby="report-phase3-title"
                className={styles.phase3ActionShell}
                data-report-shell-region="phase3"
              >
                <h2 id="report-phase3-title" className={styles.visuallyHidden}>
                  Thao tác bộ lọc và xuất báo cáo
                </h2>
                {phase3}
              </section>
            )}
            {!isMobile && <ReportRebuildAction
              canRebuild={vm.canRebuild}
              isLoading={isBuilding}
              onRebuild={() => { void vm.rebuild(); }}
            />}
          </div>
        </div>

        <div className={styles.toolbarRow} data-layout="responsive-toolbar">
          <div className={styles.period}>
            <span className={styles.periodBadge}>
              <span className={styles.periodBadgeLabel}>Kỳ báo cáo:</span>
              <strong className={styles.periodBadgeValue}>{activePresetKey === "custom"
                ? getCustomPeriodLabel(vm.displayedQuery.dateRange)
                : quickPresets.find((preset) => preset.key === activePresetKey)?.label}</strong>
            </span>
            <span className={styles.periodBadge}>
              <span className={styles.periodBadgeLabel}>Khoảng thời gian:</span>
              <strong className={styles.periodBadgeValue}>{formatAppliedPeriod(vm.displayedQuery.dateRange)}</strong>
            </span>
            <span className={styles.periodBadge}>
              <span className={styles.periodBadgeLabel}>Mốc chốt:</span>
              <strong className={styles.periodBadgeValue}>{formatGeneratedAt(vm.displayedQuery.dateRange.toExclusive)}</strong>
            </span>
            {vm.generatedAt && (
              <span className={`${styles.periodBadge} ${styles.timestampBadge}`} data-report-timestamp="true">
                <Icon iconName="Clock" className={styles.timestampIcon} aria-hidden="true" />
                <span className={styles.periodBadgeLabel}>Tính kết quả lúc:</span>
                <strong className={styles.periodBadgeValue}>{formatGeneratedAt(vm.generatedAt)}</strong>
              </span>
            )}
          </div>

          <ReportBuildStatus state={vm.state} />
        </div>
      </header>

      <div data-layout="report-filter-panel">
        <ReportFilterPanel
          appliedPresetKey={activePresetKey}
          vm={vm}
          isOpen={isFilterPanelOpen}
          onDismiss={() => setIsFilterPanelOpen(false)}
        />
      </div>

      {isBuilding && !vm.metrics && !isRefreshingResults && canViewKpi && (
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
        <ReportEmptyState onRetry={() => { void vm.reload(); }} />
      )}

      {isRefreshingResults ? (
        <div data-report-results="loading">
          {canViewKpi && <ReportKpiGridSkeleton cardCount={9} />}
          {phase2 !== undefined && <ReportPhase2Skeleton />}
        </div>
      ) : (
        <div data-report-results="ready">
          {vm.metrics && <ReportDataQualityNotice dataQuality={vm.dataQuality} />}

          {vm.metrics && canViewKpi && <ReportKpiGrid metrics={vm.metrics} onMetricSelect={onMetricSelect} slaAssessmentAvailable={vm.state === "ready" && vm.dataQuality?.status === "complete"} />}

          {phase2 !== undefined && vm.state !== "empty" && (
            <div className={styles.reportRegions}>
              <section
                aria-labelledby="report-phase2-title"
                className={styles.reportRegion}
                data-report-shell-region="phase2"
              >
                <h2 id="report-phase2-title" className={styles.visuallyHidden}>
                  Khu vực báo cáo chi tiết
                </h2>
                {phase2}
              </section>
            </div>
          )}
        </div>
      )}

      </section>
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
        phase2={(
          <div className={styles.phasePlaceholder} role="status">
            <span className={styles.visuallyHidden}>
              Đang chuẩn bị dữ liệu chi tiết và thao tác báo cáo...
            </span>
            <ReportPhase2Skeleton />
          </div>
        )}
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
      unassignedCount={vm.metrics?.unassigned}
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
        showSavedViewsButton={false}
        ref={phase3ActionsRef}
      />
    </div>
  );
  return <ReportDashboardView
    vm={vm}
    canViewKpi={canViewKpi}
    canExport={capabilities.can("report.export") && canViewKpi}
    phase2={phase2}
    phase3={phase3}
    onOpenExport={() => phase3ActionsRef.current?.openExport()}
    onMetricSelect={canViewKpi && capabilities.can("report.drill_down")
      ? openMetric
      : undefined}
  />;
};

export default ReportDashboardPage;
