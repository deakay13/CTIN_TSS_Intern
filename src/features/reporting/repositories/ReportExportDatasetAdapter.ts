import type {
  IReportCustomerProjectMetrics,
  IReportDimensionCount,
  IReportSlaRiskRow,
  IReportSlaTimelineMetrics,
  IReportWorkloadRow,
} from "../domain/models/ReportDetailModels";
import type {
  IReportExportColumn,
  IReportExportDataset,
  IReportExportDatasetPort,
  IReportExportRequest,
  ReportExportCell,
} from "../domain/models/ReportExport";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportMetrics } from "../domain/models/ReportMetrics";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { ReportType } from "../domain/models/ReportSavedView";
import type { ReportDashboardLoadResult } from "../services/ReportDashboardService";
import type ReportDashboardService from "../services/ReportDashboardService";
import type {
  IReportAuthorizedRebuildScope,
} from "../services/ReportRebuildService";
import type ReportRebuildService from "../services/ReportRebuildService";
import type ReportCustomerProjectService from "../services/ReportCustomerProjectService";
import type ReportDrilldownService from "../services/ReportDrilldownService";
import type ReportFilterOptionService from "../services/ReportFilterOptionService";
import type ReportSlaTimelineService from "../services/ReportSlaTimelineService";
import type ReportWorkloadService from "../services/ReportWorkloadService";
import type { IReportDataQuality, IReportRowsResult } from "../domain/models/ReportDataQuality";
import { formatSlaStateDisplay } from "@features/supportCore";

export interface IReportExportDatasetAdapterServices {
  readonly dashboard: Pick<ReportDashboardService, "load">;
  readonly dashboardRebuild?: Pick<ReportRebuildService, "rebuildAuthorized">;
  readonly filterOptions: Pick<ReportFilterOptionService, "load">;
  readonly workload: Pick<ReportWorkloadService, "load">;
  readonly customerProject: Pick<ReportCustomerProjectService, "load">;
  readonly slaTimeline: Pick<ReportSlaTimelineService, "load">;
  readonly drilldown?: Pick<ReportDrilldownService, "loadSlaRisk">;
  readonly getExportScope?: (
    reportType: ReportType,
    query: IReportQuery,
    options: IReportFilterOptionSnapshot,
    signal?: AbortSignal,
  ) => Promise<IReportAuthorizedRebuildScope>;
  readonly buildOwnerEmail?: string;
}

type ExportDatasetRequest = Pick<IReportExportRequest, "reportType" | "query">;
type MutableExportRow = Record<string, ReportExportCell>;

const DASHBOARD_METRICS: readonly {
  readonly key: keyof IReportMetrics;
  readonly label: string;
}[] = [
  { key: "new", label: "New" },
  { key: "open", label: "Open" },
  { key: "inProgress", label: "In Progress" },
  { key: "waiting", label: "Waiting" },
  { key: "resolved", label: "Resolved" },
  { key: "closed", label: "Closed" },
  { key: "critical", label: "Critical" },
  { key: "unassigned", label: "Unassigned" },
  { key: "atRisk", label: "At Risk" },
  { key: "breached", label: "Breached" },
];

const DASHBOARD_COLUMNS: readonly IReportExportColumn[] = [
  { key: "metric", label: "Chỉ số" },
  { key: "value", label: "Giá trị" },
];

const WORKLOAD_COLUMNS: readonly IReportExportColumn[] = [
  { key: "groupKind", label: "Loại nhóm" },
  { key: "groupKey", label: "Mã nhóm" },
  { key: "groupLabel", label: "Tên nhóm" },
  { key: "assigned", label: "Đã phân công" },
  { key: "inProgress", label: "Đang xử lý" },
  { key: "waiting", label: "Đang chờ" },
  { key: "overdue", label: "Quá hạn" },
  { key: "closed", label: "Đã đóng" },
  { key: "worklogDurationMinutes", label: "Thời lượng worklog (phút)" },
];

const CUSTOMER_COLUMNS: readonly IReportExportColumn[] = [
  { key: "grain", label: "Cấp dữ liệu" },
  { key: "customerCode", label: "Mã khách hàng" },
  { key: "projectCode", label: "Mã dự án" },
  { key: "ticketVolume", label: "Số lượng phiếu" },
  { key: "slaMetCount", label: "SLA đạt" },
  { key: "slaBreachedCount", label: "SLA vi phạm" },
  { key: "slaNotConfiguredCount", label: "Chưa cấu hình SLA" },
  { key: "responseTimeMinutes", label: "Thời gian phản hồi trung bình (phút)" },
  { key: "resolutionTimeMinutes", label: "Thời gian giải quyết trung bình (phút)" },
  { key: "topTicketTypes", label: "Loại phiếu hàng đầu" },
  { key: "topRootCauses", label: "Nguyên nhân gốc hàng đầu" },
];

const SLA_COLUMNS: readonly IReportExportColumn[] = [
  { key: "day", label: "Ngày" },
  { key: "severityKey", label: "Mức độ" },
  { key: "slaDefinitionKey", label: "Định nghĩa SLA" },
  { key: "eligibleTicketSlaCount", label: "SLA đủ điều kiện" },
  { key: "warningEventCount", label: "Cảnh báo - số event" },
  { key: "warningAffectedTicketSlaCount", label: "Cảnh báo - SLA ảnh hưởng" },
  { key: "warningRate", label: "Cảnh báo - tỷ lệ" },
  { key: "breachEventCount", label: "Vi phạm - số event" },
  { key: "breachAffectedTicketSlaCount", label: "Vi phạm - SLA ảnh hưởng" },
  { key: "breachRate", label: "Vi phạm - tỷ lệ" },
  { key: "pauseEventCount", label: "Tạm dừng - số event" },
  { key: "pauseAffectedTicketSlaCount", label: "Tạm dừng - SLA ảnh hưởng" },
  { key: "pauseRate", label: "Tạm dừng - tỷ lệ" },
  { key: "resumeEventCount", label: "Tiếp tục - số event" },
  { key: "resumeAffectedTicketSlaCount", label: "Tiếp tục - SLA ảnh hưởng" },
  { key: "resumeRate", label: "Tiếp tục - tỷ lệ" },
  { key: "escalationEventCount", label: "Chuyển cấp - số event" },
  { key: "escalationAffectedTicketSlaCount", label: "Chuyển cấp - SLA ảnh hưởng" },
  { key: "escalationRate", label: "Chuyển cấp - tỷ lệ" },
];

const SLA_RISK_COLUMNS: readonly IReportExportColumn[] = [
  { key: "ticketCode", label: "Mã phiếu" },
  { key: "slaStatus", label: "Trạng thái SLA" },
  { key: "severityCode", label: "Mức độ" },
  { key: "projectCode", label: "Dự án" },
  { key: "ticketType", label: "Loại phiếu" },
  { key: "remainingMinutes", label: "Thời gian còn lại (phút)" },
  { key: "resolutionDueAt", label: "Hạn xử lý" },
  { key: "assigneeEmail", label: "Người xử lý" },
];

const abortError = (): Error => {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
};

const throwIfAborted = (signal?: AbortSignal): void => {
  if (signal?.aborted) throw abortError();
};

const numberOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const stringOrNull = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

const dimensionsOrNull = (values: readonly IReportDimensionCount[]): string | null =>
  values.length === 0
    ? null
    : values.map((value) => `${value.key}: ${value.count}`).join("; ");

const frozenDataset = (
  columns: readonly IReportExportColumn[],
  rows: readonly MutableExportRow[],
  dataQuality: IReportDataQuality,
): IReportExportDataset => Object.freeze({
  columns: Object.freeze(columns.map((column) => Object.freeze({ ...column }))),
  rows: Object.freeze(rows.map((row) => Object.freeze({ ...row }))),
  dataQuality: Object.freeze({
    ...dataQuality,
    reasonCounts: Object.freeze({ ...dataQuality.reasonCounts }),
  }),
});

export class ReportExportDatasetAdapter implements IReportExportDatasetPort {
  private readonly prepared = new WeakMap<
  IReportQuery,
  Map<ReportType, IReportExportDataset>
  >();
  private readonly attempts = new WeakMap<IReportQuery, Map<ReportType, object>>();

  public constructor(private readonly services: IReportExportDatasetAdapterServices) {}

  public async count(request: ExportDatasetRequest, signal?: AbortSignal): Promise<number> {
    const attempt = {};
    this.deletePrepared(request);
    this.setAttempt(request, attempt);
    try {
      throwIfAborted(signal);
      const options = await this.services.filterOptions.load(signal);
      throwIfAborted(signal);
      const dataset = await this.createDataset(request, options, signal);
      throwIfAborted(signal);
      if (!this.isCurrentAttempt(request, attempt)) {
        throw new Error("REPORT_EXPORT_DATA_UNAVAILABLE");
      }
      const byReportType = this.prepared.get(request.query) ?? new Map<ReportType, IReportExportDataset>();
      byReportType.set(request.reportType, dataset);
      this.prepared.set(request.query, byReportType);
      this.clearAttempt(request, attempt);
      return dataset.rows.length;
    } catch (error) {
      if (this.isCurrentAttempt(request, attempt)) {
        this.deletePrepared(request);
        this.clearAttempt(request, attempt);
      }
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new Error("REPORT_EXPORT_DATA_UNAVAILABLE");
    }
  }

  public async load(request: ExportDatasetRequest, signal?: AbortSignal): Promise<IReportExportDataset> {
    const byReportType = this.prepared.get(request.query);
    const dataset = byReportType?.get(request.reportType);
    if (!dataset) throw new Error("REPORT_EXPORT_NOT_PREPARED");

    this.deletePrepared(request);
    throwIfAborted(signal);
    return dataset;
  }

  private async createDataset(
    request: ExportDatasetRequest,
    options: IReportFilterOptionSnapshot,
    signal?: AbortSignal,
  ): Promise<IReportExportDataset> {
    const authorizedScope = this.services.getExportScope
      ? await this.services.getExportScope(request.reportType, request.query, options, signal)
      : undefined;
    switch (request.reportType) {
      case "Dashboard":
        return this.dashboardDataset(await this.loadDashboard(request.query, signal, authorizedScope));
      case "Workload":
        return this.workloadDataset(await this.services.workload.load(
          request.query,
          options,
          signal,
          authorizedScope?.dataScope,
        ));
      case "Customer":
        return this.customerDataset(await this.services.customerProject.load(
          request.query,
          options,
          signal,
          authorizedScope?.dataScope,
        ));
      case "SLA":
        return this.slaDataset(await this.services.slaTimeline.load(
          request.query,
          options,
          signal,
          authorizedScope?.dataScope,
        ));
      case "SlaRisk": {
        if (!this.services.drilldown) throw new Error("REPORT_EXPORT_DATA_UNAVAILABLE");
        const slaState = await this.services.drilldown.loadSlaRisk(
          request.query,
          options,
          request.query.dateRange.toExclusive,
          signal,
        );
        return this.slaRiskDataset(slaState);
      }
    }
  }

  private async loadDashboard(
    query: IReportQuery,
    signal: AbortSignal | undefined,
    authorizedScope: IReportAuthorizedRebuildScope | undefined,
  ): Promise<ReportDashboardLoadResult> {
    if (!authorizedScope) return this.services.dashboard.load(query, signal);
    if (!this.services.dashboardRebuild || !this.services.buildOwnerEmail) {
      throw new Error("REPORT_EXPORT_DATA_UNAVAILABLE");
    }
    return this.services.dashboardRebuild.rebuildAuthorized({
      query,
      buildOwnerEmail: this.services.buildOwnerEmail,
      signal,
    }, authorizedScope);
  }

  private dashboardDataset(result: ReportDashboardLoadResult): IReportExportDataset {
    if (result.state !== "ready") throw new Error("REPORT_EXPORT_DATA_UNAVAILABLE");
    return frozenDataset(DASHBOARD_COLUMNS, DASHBOARD_METRICS.map(({ key, label }) => ({
      metric: label,
      value: numberOrNull(result.metrics[key]),
    })), result.dataQuality);
  }

  private workloadDataset(result: IReportRowsResult<IReportWorkloadRow>): IReportExportDataset {
    return frozenDataset(WORKLOAD_COLUMNS, result.rows.map((row) => ({
      groupKind: stringOrNull(row.groupKind),
      groupKey: stringOrNull(row.groupKey),
      groupLabel: stringOrNull(row.groupLabel),
      assigned: numberOrNull(row.assigned),
      inProgress: numberOrNull(row.inProgress),
      waiting: numberOrNull(row.waiting),
      overdue: row.overdue?.kind === "count" ? numberOrNull(row.overdue.value) : null,
      closed: numberOrNull(row.closed),
      worklogDurationMinutes: row.worklogDuration?.kind === "minutes"
        ? numberOrNull(row.worklogDuration.value)
        : null,
    })), result.dataQuality);
  }

  private customerDataset(result: IReportRowsResult<IReportCustomerProjectMetrics>): IReportExportDataset {
    return frozenDataset(CUSTOMER_COLUMNS, result.rows.map((row) => ({
      grain: stringOrNull(row.grain),
      customerCode: stringOrNull(row.customerCode),
      projectCode: stringOrNull(row.projectCode),
      ticketVolume: numberOrNull(row.ticketVolume),
      slaMetCount: numberOrNull(row.slaMetCount),
      slaBreachedCount: numberOrNull(row.slaBreachedCount),
      slaNotConfiguredCount: numberOrNull(row.slaNotConfiguredCount),
      responseTimeMinutes: numberOrNull(row.responseTimeMinutes),
      resolutionTimeMinutes: numberOrNull(row.resolutionTimeMinutes),
      topTicketTypes: dimensionsOrNull(row.topTicketTypes),
      topRootCauses: dimensionsOrNull(row.topRootCauses),
    })), result.dataQuality);
  }

  private slaDataset(result: IReportRowsResult<IReportSlaTimelineMetrics>): IReportExportDataset {
    return frozenDataset(SLA_COLUMNS, result.rows.map((row) => ({
      day: stringOrNull(row.day),
      severityKey: stringOrNull(row.severityKey),
      slaDefinitionKey: stringOrNull(row.slaDefinitionKey),
      eligibleTicketSlaCount: numberOrNull(row.eligibleTicketSlaCount),
      warningEventCount: numberOrNull(row.warning.eventCount),
      warningAffectedTicketSlaCount: numberOrNull(row.warning.affectedTicketSlaCount),
      warningRate: row.warning.availability === "available" ? numberOrNull(row.warning.rate) : null,
      breachEventCount: numberOrNull(row.breach.eventCount),
      breachAffectedTicketSlaCount: numberOrNull(row.breach.affectedTicketSlaCount),
      breachRate: row.breach.availability === "available" ? numberOrNull(row.breach.rate) : null,
      pauseEventCount: numberOrNull(row.pause.eventCount),
      pauseAffectedTicketSlaCount: numberOrNull(row.pause.affectedTicketSlaCount),
      pauseRate: row.pause.availability === "available" ? numberOrNull(row.pause.rate) : null,
      resumeEventCount: numberOrNull(row.resume.eventCount),
      resumeAffectedTicketSlaCount: numberOrNull(row.resume.affectedTicketSlaCount),
      resumeRate: row.resume.availability === "available" ? numberOrNull(row.resume.rate) : null,
      escalationEventCount: numberOrNull(row.escalation.eventCount),
      escalationAffectedTicketSlaCount: numberOrNull(row.escalation.affectedTicketSlaCount),
      escalationRate: row.escalation.availability === "available" ? numberOrNull(row.escalation.rate) : null,
    })), result.dataQuality);
  }

  private slaRiskDataset(result: IReportRowsResult<IReportSlaRiskRow>): IReportExportDataset {
    return frozenDataset(SLA_RISK_COLUMNS, result.rows.map((row) => ({
      ticketCode: stringOrNull(row.ticketCode),
      slaStatus: formatSlaStateDisplay(row.slaStatus),
      severityCode: stringOrNull(row.severityCode),
      projectCode: stringOrNull(row.projectCode),
      ticketType: stringOrNull(row.ticketType) ?? "Chưa phân loại",
      remainingMinutes: numberOrNull(row.remainingMinutes),
      resolutionDueAt: stringOrNull(row.resolutionDueAt),
      assigneeEmail: stringOrNull(row.assigneeEmail) ?? "Chưa phân công",
    })), result.dataQuality);
  }

  private deletePrepared(request: ExportDatasetRequest): void {
    const byReportType = this.prepared.get(request.query);
    if (!byReportType) return;
    byReportType.delete(request.reportType);
    if (byReportType.size === 0) this.prepared.delete(request.query);
  }

  private setAttempt(request: ExportDatasetRequest, attempt: object): void {
    const byReportType = this.attempts.get(request.query) ?? new Map<ReportType, object>();
    byReportType.set(request.reportType, attempt);
    this.attempts.set(request.query, byReportType);
  }

  private isCurrentAttempt(request: ExportDatasetRequest, attempt: object): boolean {
    return this.attempts.get(request.query)?.get(request.reportType) === attempt;
  }

  private clearAttempt(request: ExportDatasetRequest, attempt: object): void {
    const byReportType = this.attempts.get(request.query);
    if (!byReportType || byReportType.get(request.reportType) !== attempt) return;
    byReportType.delete(request.reportType);
    if (byReportType.size === 0) this.attempts.delete(request.query);
  }
}

export default ReportExportDatasetAdapter;
