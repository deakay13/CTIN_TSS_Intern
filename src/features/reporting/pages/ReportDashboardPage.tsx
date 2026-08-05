import {
  DefaultButton,
  MessageBar,
  MessageBarType,
  ProgressIndicator,
} from "@fluentui/react";
import { saveAs } from "file-saver";
import * as React from "react";
import { useNavigate } from "react-router-dom";

import ReportBuildStatus from "../components/ReportBuildStatus";
import ReportFilterPanel from "../components/ReportFilterPanel";
import ReportKpiGrid from "../components/ReportKpiGrid";
import ReportRebuildAction from "../components/ReportRebuildAction";
import ReportPhase2Panel, {
  type IReportPhase2PanelHandle,
} from "../components/phase2/ReportPhase2Panel";
import ReportPhase3Actions from "../components/phase3/ReportPhase3Actions";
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

import styles from "./ReportDashboardPage.module.scss";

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
  if (error === "REPORT_WORK_BUDGET_EXCEEDED") {
    return "Khối lượng dữ liệu vượt giới hạn an toàn. Vui lòng thử lại sau.";
  }
  if (error === "REPORT_REBUILD_FAILED") {
    return "Không thể tính lại báo cáo. Vui lòng thử lại.";
  }
  if (error === "CACHE_INVALID") {
    return "Dữ liệu báo cáo đã lưu không hợp lệ. Vui lòng tính lại báo cáo.";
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
  onMetricSelect,
}) => {
  const isBuilding = vm.state === "calculating";

  return (
    <section className={styles.page} aria-labelledby="report-dashboard-title">
      <header className={styles.header}>
        <div>
          <h1 id="report-dashboard-title">Tổng quan báo cáo</h1>
          <p className={styles.description}>
            Tổng hợp số liệu theo kỳ và bộ lọc đã áp dụng (UTC+7).
          </p>
        </div>
        <ReportRebuildAction
          canCancel={vm.canCancel}
          canRebuild={vm.canRebuild}
          onRebuild={() => { void vm.rebuild(); }}
          onCancel={vm.cancel}
        />
      </header>

      <div className={styles.toolbar} data-layout="responsive-toolbar">
        <div className={styles.period}>
          <span>Kỳ báo cáo</span>
          <strong>{formatAppliedPeriod(vm.displayedQuery.dateRange)}</strong>
          {vm.generatedAt && <span>Dữ liệu đến {formatGeneratedAt(vm.generatedAt)}</span>}
        </div>
        <ReportBuildStatus state={vm.state} />
      </div>

      <ReportFilterPanel vm={vm} />

      {isBuilding && (
        <ProgressIndicator
          label={vm.progressLabel || "Đang tính báo cáo..."}
          description={vm.canCancel
            ? "Bạn có thể hủy nếu không muốn tiếp tục chờ."
            : "Vui lòng chờ lượt tính hiện tại hoàn tất."}
        />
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
          actions={<DefaultButton className={styles.retryAction} text="Thử lại" onClick={() => { void vm.reload(); }} />}
        >
          Không thể tải báo cáo. {errorMessage(vm.error)}
        </MessageBar>
      )}

      {vm.state === "empty" && (
        <MessageBar
          messageBarType={MessageBarType.info}
          actions={<DefaultButton className={styles.retryAction} text="Thử lại" onClick={() => { void vm.reload(); }} />}
        >
          Chưa có kết quả báo cáo cho bộ lọc này. Hãy tính lại để tạo số liệu.
        </MessageBar>
      )}

      {vm.state === "loading" && !vm.metrics && (
        <ProgressIndicator label="Đang tải báo cáo..." />
      )}

      {vm.metrics && <ReportKpiGrid metrics={vm.metrics} onMetricSelect={onMetricSelect} />}

      {(phase2 !== undefined || phase3 !== undefined) && (
        <div className={styles.reportRegions}>
          {phase2 !== undefined && (
            <section
              aria-labelledby="report-phase2-title"
              className={styles.reportRegion}
              data-report-shell-region="phase2"
            >
              <h2 className={styles.sectionTitle} id="report-phase2-title">Báo cáo chi tiết</h2>
              {phase2}
            </section>
          )}
          {phase3 !== undefined && (
            <section
              aria-labelledby="report-phase3-title"
              className={styles.reportRegion}
              data-report-shell-region="phase3"
            >
              <h2 className={styles.sectionTitle} id="report-phase3-title">Thao tác báo cáo</h2>
              {phase3}
            </section>
          )}
        </div>
      )}
    </section>
  );
};

interface IPhase3Selection {
  readonly displayedQueryIdentity: IReportQuery;
  readonly query: IReportQuery;
  readonly reportType: ReportType;
}

export const ReportDashboardPage: React.FC<IReportDashboardPageProps> = (props) => {
  const capabilities = props.capabilities || createUnavailableReportRuntimeAccess(props.access.principalEmail);
  const vm = useReportDashboardVM({
    ...props,
    canLoadKpi: capabilities.can("report.kpi.view"),
  });
  const navigate = useNavigate();
  const phase2Ref = React.useRef<IReportPhase2PanelHandle>(null);
  const phase3FocusRef = React.useRef<HTMLDivElement>(null);
  const [phase3Selection, setPhase3Selection] = React.useState<IPhase3Selection>({
    displayedQueryIdentity: vm.displayedQuery,
    query: vm.displayedQuery,
    reportType: "Dashboard",
  });
  const [exportFocusVersion, setExportFocusVersion] = React.useState(0);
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
    if (exportFocusVersion > 0) phase3FocusRef.current?.focus();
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
        phase2={(
          <div className={styles.phasePlaceholder} role="status">
            Đang chuẩn bị dữ liệu chi tiết và thao tác báo cáo...
          </div>
        )}
      />
    );
  }

  const phase2 = (
    <ReportPhase2Panel
      capabilities={capabilities}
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
        onRestore={restore}
        options={vm.options}
        reportType={effectivePhase3Selection.reportType}
        savedViewsQuery={vm.appliedQuery}
        services={props.services.phase3}
      />
    </div>
  );
  return <ReportDashboardView
    vm={vm}
    phase2={phase2}
    phase3={phase3}
    onMetricSelect={capabilities.can("report.kpi.view") && capabilities.can("report.drill_down")
      ? openMetric
      : undefined}
  />;
};

export default ReportDashboardPage;
