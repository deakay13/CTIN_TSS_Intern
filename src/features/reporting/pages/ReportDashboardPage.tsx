import {
  DefaultButton,
  MessageBar,
  MessageBarType,
  ProgressIndicator,
} from "@fluentui/react";
import * as React from "react";

import ReportBuildStatus from "../components/ReportBuildStatus";
import ReportFilterPanel from "../components/ReportFilterPanel";
import ReportKpiGrid from "../components/ReportKpiGrid";
import ReportRebuildAction from "../components/ReportRebuildAction";
import type { IReportDateRange } from "../domain/models/ReportQuery";
import {
  useReportDashboardVM,
  type IReportDashboardServices,
  type IReportDashboardVM,
} from "../viewmodels/useReportDashboardVM";

import styles from "./ReportDashboardPage.module.scss";

export interface IReportDashboardPageProps {
  readonly services: IReportDashboardServices;
  readonly buildOwnerEmail: string;
  readonly now?: () => Date;
}

export interface IReportDashboardViewProps {
  readonly vm: IReportDashboardVM;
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
  const to = formatReportDate(dateRange.toExclusive);
  return from && to ? `Từ ${from} đến trước ${to}` : "Kỳ báo cáo đã áp dụng";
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

export const ReportDashboardView: React.FC<IReportDashboardViewProps> = ({ vm }) => {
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

      {vm.metrics && <ReportKpiGrid metrics={vm.metrics} />}
    </section>
  );
};

export const ReportDashboardPage: React.FC<IReportDashboardPageProps> = (props) => {
  const vm = useReportDashboardVM(props);
  return <ReportDashboardView vm={vm} />;
};

export default ReportDashboardPage;
