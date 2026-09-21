import type {
  IReportCustomerProjectMetrics,
  IReportDimensionCount,
  IReportSlaRiskRow,
  IReportSlaTimelineMetrics,
  IReportWorkloadRow,
} from "../domain/models/ReportDetailModels";
import type {
  IReportExportAdditionalSheet,
  IReportExportColumn,
  IReportExportDataset,
  IReportExportDatasetPort,
  IReportExportRequest,
  ReportExportCell,
} from "../domain/models/ReportExport";
import type { IReportTicketFact } from "../domain/models/ReportFacts";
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
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import type { IReportRepository, IReportSourceData } from "./interfaces/IReportRepository";
import type ReportQueryService from "../services/ReportQueryService";
import { formatSlaStateDisplay, formatTicketTypeDisplay } from "@features/supportCore";

export interface IReportExportDatasetAdapterServices {
  readonly dashboard: Pick<ReportDashboardService, "load">;
  readonly dashboardRebuild?: Pick<ReportRebuildService, "rebuildAuthorized">;
  readonly filterOptions: Pick<ReportFilterOptionService, "load"> &
    Partial<Pick<ReportFilterOptionService, "resolve">>;
  readonly sourceRepository?: Pick<IReportRepository, "loadSourceData">;
  readonly query?: Pick<ReportQueryService, "normalize">;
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

const DASHBOARD_DETAIL_COLUMNS: readonly IReportExportColumn[] = [
  { key: "ticketCode", label: "Mã phiếu" },
  { key: "subject", label: "Tiêu đề" },
  { key: "status", label: "Trạng thái" },
  { key: "severityCode", label: "Mức độ" },
  { key: "priority", label: "Ưu tiên" },
  { key: "customer", label: "Khách hàng" },
  { key: "project", label: "Dự án" },
  { key: "requesterName", label: "Người yêu cầu" },
  { key: "assigneeName", label: "Kỹ sư xử lý" },
  { key: "teamName", label: "Đội hỗ trợ" },
  { key: "ticketType", label: "Loại phiếu" },
  { key: "createdAt", label: "Ngày tạo" },
  { key: "resolutionDueAt", label: "Hạn SLA" },
  { key: "slaStatus", label: "Trạng thái SLA" },
  { key: "resolvedAt", label: "Ngày giải quyết" },
  { key: "closedAt", label: "Ngày đóng" },
  { key: "resolution", label: "Giải pháp" },
];

const TICKET_STATUS_LABELS: Readonly<Record<IReportTicketFact["currentStatus"], string>> = {
  New: "Mới",
  Triage: "Phân loại",
  Assigned: "Đã phân công",
  "In Progress": "Đang xử lý",
  Waiting: "Đang chờ",
  Resolved: "Đã giải quyết",
  "Pending Approval": "Chờ phê duyệt",
  Closed: "Đã đóng",
  Cancelled: "Đã hủy",
  "Soft Deleted": "Đã xóa tạm",
};

const ALL_REPORT_DATA_SCOPE: IReportDataScopeQuery = {
  all: true,
  customerIds: [],
  projectIds: [],
  teamIds: [],
  participantTicketIds: [],
};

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
  metadata?: string,
  additionalSheets?: readonly IReportExportAdditionalSheet[],
): IReportExportDataset => Object.freeze({
  columns: Object.freeze(columns.map((column) => Object.freeze({ ...column }))),
  rows: Object.freeze(rows.map((row) => Object.freeze({ ...row }))),
  dataQuality: Object.freeze({
    ...dataQuality,
    reasonCounts: Object.freeze({ ...dataQuality.reasonCounts }),
  }),
  ...(metadata === undefined ? {} : { metadata }),
  ...(additionalSheets === undefined ? {} : {
    additionalSheets: Object.freeze(additionalSheets.map((sheet) => Object.freeze({
      ...sheet,
      ...(sheet.metadata === undefined ? {} : { metadata: sheet.metadata }),
      columns: Object.freeze(sheet.columns.map((column) => Object.freeze({ ...column }))),
      rows: Object.freeze(sheet.rows.map((row) => Object.freeze({ ...row }))),
      dataQuality: Object.freeze({
        ...sheet.dataQuality,
        reasonCounts: Object.freeze({ ...sheet.dataQuality.reasonCounts }),
      }),
    }))),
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
      return dataset.additionalSheets?.length
        ? dataset.additionalSheets.reduce((total, sheet) => total + sheet.rows.length, 0)
        : dataset.rows.length;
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
      case "Dashboard": {
        const dashboard = await this.loadDashboard(request.query, signal, authorizedScope);
        if (dashboard.state !== "ready") return this.dashboardDataset(dashboard, request.query);
        return this.dashboardDataset(
          dashboard,
          request.query,
          await this.loadDashboardDetails(request.query, options, signal, authorizedScope),
        );
      }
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

  private async loadDashboardDetails(
    query: IReportQuery,
    options: IReportFilterOptionSnapshot,
    signal: AbortSignal | undefined,
    authorizedScope: IReportAuthorizedRebuildScope | undefined,
  ): Promise<IReportExportAdditionalSheet | undefined> {
    const sourceRepository = this.services.sourceRepository;
    const filterOptions = this.services.filterOptions;
    if (!sourceRepository || !this.services.query || !filterOptions.resolve) return undefined;

    const normalizedQuery = this.services.query.normalize(query);
    const buildStartedAtUtc = new Date().toISOString();
    if (Date.parse(normalizedQuery.dateRange.toExclusive) > Date.parse(buildStartedAtUtc)) {
      throw new Error("REPORT_QUERY_FUTURE_CUTOFF");
    }

    const source = await sourceRepository.loadSourceData({
      fromInclusiveUtc: normalizedQuery.dateRange.fromInclusive,
      toExclusiveUtc: normalizedQuery.dateRange.toExclusive,
      buildStartedAtUtc,
      filter: filterOptions.resolve(normalizedQuery.filter, options),
      dataScope: authorizedScope?.dataScope ?? ALL_REPORT_DATA_SCOPE,
      budget: new ReportWorkBudget(() => Date.now(), signal),
      signal,
    });
    throwIfAborted(signal);
    return this.dashboardDetailDataset(source, options, normalizedQuery);
  }

  private dashboardDetailDataset(
    source: IReportSourceData,
    options: IReportFilterOptionSnapshot,
    query: IReportQuery,
  ): IReportExportAdditionalSheet {
    const assigneeLabels = new Map<string, string>();
    options.assignees.forEach((assignee) => {
      assigneeLabels.set(assignee.key.trim().toLowerCase(), assignee.label);
      assigneeLabels.set(String(assignee.id), assignee.label);
    });
    const teamLabels = new Map<string, string>();
    options.teams.forEach((team) => {
      teamLabels.set(String(team.id), team.label);
      teamLabels.set(team.key.trim().toLowerCase(), team.label);
    });
    const slaByTicketId = new Map(source.ticketSla.map((sla) => [sla.ticketId, sla]));

    return {
      name: "Chi tiết phiếu",
      title: "DANH SÁCH PHIẾU HỖ TRỢ",
      metadata: this.queryMetadata(query),
      columns: DASHBOARD_DETAIL_COLUMNS,
      rows: source.tickets.map((ticket) => {
        const sla = slaByTicketId.get(ticket.id);
        const assigneeKey = ticket.primaryAssigneeEmail?.trim().toLowerCase();
        const assigneeName = (assigneeKey ? assigneeLabels.get(assigneeKey) : undefined)
          ?? (ticket.primaryAssigneeId === undefined
            ? undefined
            : assigneeLabels.get(String(ticket.primaryAssigneeId)))
          ?? ticket.primaryAssigneeEmail
          ?? "Chưa phân công";
        const teamName = ticket.assignedTeamId === undefined
          ? "Chưa phân công"
          : teamLabels.get(String(ticket.assignedTeamId)) ?? String(ticket.assignedTeamId);
        return {
          ticketCode: stringOrNull(ticket.ticketCode),
          subject: stringOrNull(ticket.subject),
          status: TICKET_STATUS_LABELS[ticket.currentStatus] ?? ticket.currentStatus,
          severityCode: stringOrNull(ticket.severityCode),
          priority: stringOrNull(ticket.priority),
          customer: stringOrNull(ticket.customerName) ?? stringOrNull(ticket.customerCode),
          project: stringOrNull(ticket.projectName) ?? stringOrNull(ticket.projectCode),
          requesterName: stringOrNull(ticket.requesterName) ?? stringOrNull(ticket.requesterEmail),
          assigneeName,
          teamName,
          ticketType: formatTicketTypeDisplay(ticket.ticketType) || ticket.ticketType,
          createdAt: stringOrNull(ticket.createdAt),
          resolutionDueAt: stringOrNull(sla?.resolutionDueAt),
          slaStatus: sla ? (formatSlaStateDisplay(sla.currentStatus) || sla.currentStatus) : "Chưa có SLA",
          resolvedAt: stringOrNull(ticket.resolvedAt),
          closedAt: stringOrNull(ticket.closedAt),
          resolution: stringOrNull(ticket.resolution),
        };
      }),
      dataQuality: source.dataQuality,
      kind: "detail",
    };
  }

  private queryMetadata(query: IReportQuery): string {
    const activeFilterCount = (Object.keys(query.filter) as Array<keyof IReportQuery["filter"]>)
      .reduce((count, key) => count + query.filter[key].length, 0);
    const filterNote = activeFilterCount > 0
      ? ` | Bộ lọc đang áp dụng: ${activeFilterCount}`
      : "";
    return `Kỳ báo cáo: ${this.formatQueryDate(query.dateRange.fromInclusive)} đến ${this.formatQueryDate(query.dateRange.toExclusive)}${filterNote}`;
  }

  private formatQueryDate(value: string): string {
    const date = new Date(value);
    return Number.isFinite(date.getTime())
      ? date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
      : value;
  }

  private dashboardDataset(
    result: ReportDashboardLoadResult,
    query: IReportQuery,
    detail?: IReportExportAdditionalSheet,
  ): IReportExportDataset {
    if (result.state !== "ready") throw new Error("REPORT_EXPORT_DATA_UNAVAILABLE");
    return frozenDataset(
      DASHBOARD_COLUMNS,
      DASHBOARD_METRICS.map(({ key, label }) => ({
        metric: label,
        value: numberOrNull(result.metrics[key]),
      })),
      result.dataQuality,
      this.queryMetadata(query),
      detail ? [detail] : undefined,
    );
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
