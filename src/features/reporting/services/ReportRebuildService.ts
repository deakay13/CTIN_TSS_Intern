import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type {
  IReportResult,
  IReportSummaryEnvelope,
  IReportSummaryRecord,
} from "../domain/models/ReportSummary";
import ReportMetricPolicy from "../domain/policies/ReportMetricPolicy";
import ReportStateReconstructor from "../domain/policies/ReportStateReconstructor";
import type { IReportRepository } from "../repositories/interfaces/IReportRepository";
import ReportCacheRecordInterpreter, {
  type ReportDashboardLoadResult,
} from "./ReportCacheRecordInterpreter";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService, { REPORT_CACHE_KEY_ALGORITHM_VERSION } from "./ReportQueryService";
import ReportSummarySerializer from "./ReportSummarySerializer";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import type { IReportRuntimeAccess } from "./ReportServiceBundle";
import ReportDataScopeQueryPolicy, {
  type IReportDataScopeQuery,
} from "../domain/policies/ReportDataScopeQueryPolicy";
import { logReportSourceQuality } from "./ReportSourceQualityLogger";
import ReportHistoricalFilterPolicy from "../domain/policies/ReportHistoricalFilterPolicy";

type IReportSourceRepository = Pick<IReportRepository, "loadSourceData"> & { clear?(): void };

export type ReportRebuildProgressStage =
  | "validate-query"
  | "acquire-lease"
  | "load-tickets"
  | "load-sla"
  | "load-activities"
  | "reconstruct-state"
  | "calculate-metrics"
  | "validate-result"
  | "save-summary";

export interface IReportRebuildRequest {
  readonly query: IReportQuery;
  readonly buildOwnerEmail: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (stage: ReportRebuildProgressStage) => void;
}

/** Internal-only input produced after report/export authorization succeeds. */
export interface IReportAuthorizedRebuildScope {
  readonly dataScope: IReportDataScopeQuery;
  readonly scopeFingerprint: string;
}

export class ReportRebuildService {
  private readonly historicalFilterPolicy = new ReportHistoricalFilterPolicy();
  private readonly cacheInterpreter: ReportCacheRecordInterpreter;
  private readonly dataScopePolicy: ReportDataScopeQueryPolicy;
  private readonly sourceRepository: IReportSourceRepository;

  public constructor(
    private readonly repository: IReportRepository,
    private readonly queryService: ReportQueryService,
    private readonly optionService: ReportFilterOptionService,
    private readonly reconstructor: ReportStateReconstructor,
    private readonly metricPolicy: ReportMetricPolicy,
    private readonly serializer: ReportSummarySerializer,
    private readonly now: () => Date = () => new Date(),
    private readonly runtimeAccess?: Pick<IReportRuntimeAccess, "assertAllowed" | "snapshot" | "getPrimaryDashboardAction">,
    dataScopePolicy?: ReportDataScopeQueryPolicy,
    sourceRepository?: IReportSourceRepository,
  ) {
    this.cacheInterpreter = new ReportCacheRecordInterpreter(serializer);
    this.dataScopePolicy = dataScopePolicy || new ReportDataScopeQueryPolicy();
    this.sourceRepository = sourceRepository || repository;
  }

  public async rebuild(
    request: IReportRebuildRequest,
  ): Promise<ReportDashboardLoadResult> {
    return this.rebuildWithScope(request);
  }

  public async rebuildAuthorized(
    request: IReportRebuildRequest,
    authorizedScope: IReportAuthorizedRebuildScope,
  ): Promise<ReportDashboardLoadResult> {
    if (!authorizedScope || !authorizedScope.scopeFingerprint.trim()) {
      throw new Error("REPORT_DATA_SCOPE_INVALID");
    }
    return this.rebuildWithScope(request, authorizedScope);
  }

  private async rebuildWithScope(
    request: IReportRebuildRequest,
    authorizedScope?: IReportAuthorizedRebuildScope,
  ): Promise<ReportDashboardLoadResult> {
    const action = this.runtimeAccess?.getPrimaryDashboardAction() || "report.kpi.view";
    await this.runtimeAccess?.assertAllowed(action);
    this.progress(request, "validate-query");
    const query = this.queryService.normalize(request.query);
    const buildStartedAt = this.requireNow();
    const buildStartedAtUtc = buildStartedAt.toISOString();
    if (Date.parse(query.dateRange.toExclusive) > buildStartedAt.getTime()) {
      throw new Error("REPORT_QUERY_FUTURE_CUTOFF");
    }
    let optionSnapshot: IReportFilterOptionSnapshot;
    try {
      optionSnapshot = await this.optionService.load(request.signal);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new Error("REPORT_FILTER_OPTION_SOURCE_INVALID");
    }
    const resolvedFilter = this.optionService.resolve(
      query.filter,
      optionSnapshot,
    );
    const dataScope = authorizedScope?.dataScope || (this.runtimeAccess
      ? await this.dataScopePolicy.resolve({
        action,
        query,
        scope: this.runtimeAccess.snapshot.decisions[action].scope,
      }, optionSnapshot, request.signal)
      : { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] });
    const cacheKey = await this.queryService.createCacheKey(
      query,
      undefined,
      REPORT_CACHE_KEY_ALGORITHM_VERSION,
      authorizedScope?.scopeFingerprint || this.runtimeAccess?.snapshot.decisions[action].scope.fingerprint,
    );
    const periodKey = this.createPeriodKey(query.dateRange.toExclusive);

    this.progress(request, "acquire-lease");
    const lease = await this.repository.acquireLease({
      cacheKey,
      periodKey,
      query,
      buildOwnerEmail: request.buildOwnerEmail,
      buildStartedAtUtc,
      signal: request.signal,
    });
    if (lease.acquired === false) {
      return this.reloadCurrent(cacheKey, query, request.signal);
    }

    const budget = new ReportWorkBudget(
      () => this.requireNow().getTime(),
      request.signal,
    );

    try {
      this.sourceRepository.clear?.();
      this.progress(request, "load-tickets");
      this.progress(request, "load-sla");
      this.progress(request, "load-activities");
      const source = await this.sourceRepository.loadSourceData({
        fromInclusiveUtc: query.dateRange.fromInclusive,
        toExclusiveUtc: query.dateRange.toExclusive,
        buildStartedAtUtc,
        filter: resolvedFilter,
        dataScope,
        budget,
        signal: request.signal,
      });

      this.progress(request, "reconstruct-state");
      const cutoffState = this.reconstructor.reconstructCutoffState({
        tickets: source.tickets,
        ticketSla: source.ticketSla,
        statusActivities: source.statusActivities,
        slaEvents: source.slaEvents,
        cutoff: query.dateRange.toExclusive,
        buildStartedAt: buildStartedAtUtc,
      });
      const filteredSource = this.historicalFilterPolicy.apply(source, cutoffState, resolvedFilter);

      this.progress(request, "calculate-metrics");
      const metrics = this.metricPolicy.calculate({
        tickets: filteredSource.tickets,
        statusActivities: filteredSource.statusActivities,
        slaEvents: filteredSource.slaEvents,
        cutoffState,
        fromInclusive: query.dateRange.fromInclusive,
        toExclusive: query.dateRange.toExclusive,
        buildStartedAt: buildStartedAtUtc,
      });
      const result: IReportResult = {
        generatedAt: buildStartedAtUtc,
        sourceCounts: {
          tickets: source.tickets.length,
          relatedRows:
            source.ticketSla.length +
            source.slaEvents.length +
            source.statusActivities.length,
        },
        metrics,
        dataQuality: source.dataQuality,
      };
      if (source.dataQuality.status === "partial") {
        logReportSourceQuality(source.dataQuality, source.quarantineEvidence, "partial");
      }
      const envelope: IReportSummaryEnvelope = {
        schemaVersion: 1,
        query,
        result,
      };

      this.progress(request, "validate-result");
      const validatedEnvelope = this.validateEnvelope(envelope, query);

      this.progress(request, "save-summary");
      budget.assertActive();
      const committed = await this.repository.commitReady({
        recordId: lease.record.id,
        cacheKey,
        periodKey,
        etag: lease.record.etag,
        envelope: validatedEnvelope,
        signal: request.signal,
      });
      return this.cacheInterpreter.interpret(committed, query);
    } catch (error) {
      if (this.isEtagConflict(error)) {
        return this.reloadCurrent(cacheKey, query);
      }
      return this.handleFailure(error, lease.record, cacheKey, query);
    }
  }

  private validateEnvelope(
    envelope: IReportSummaryEnvelope,
    query: IReportQuery,
  ): IReportSummaryEnvelope {
    let serialized: string;
    try {
      serialized = JSON.stringify(envelope);
    } catch (error) {
      throw new Error("CACHE_INVALID");
    }
    const parsed = this.serializer.deserialize(serialized, {
      expectedQuery: query,
      buildStatus: "Ready",
    });
    if (parsed.ok === false) throw new Error(parsed.code);
    return parsed.value;
  }

  private async reloadCurrent(
    cacheKey: string,
    query: IReportQuery,
    signal?: AbortSignal,
  ): Promise<ReportDashboardLoadResult> {
    let current: IReportSummaryRecord | undefined;
    try {
      current = await this.repository.findSummary(cacheKey, signal);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      return { state: "invalid", error: "CACHE_INVALID" };
    }
    return current
      ? this.cacheInterpreter.interpret(current, query)
      : { state: "empty", error: "REPORT_CACHE_RELOAD_MISSING" };
  }

  private async handleFailure(
    originalError: unknown,
    leasedRecord: IReportSummaryRecord,
    cacheKey: string,
    query: IReportQuery,
  ): Promise<ReportDashboardLoadResult> {
    try {
      await this.repository.markFailed({
        id: leasedRecord.id,
        etag: leasedRecord.etag,
      });
    } catch (cleanupError) {
      // Cleanup is best-effort and must not replace the rebuild error.
    }

    let current: IReportSummaryRecord | undefined;
    try {
      current = await this.repository.findSummary(cacheKey);
    } catch (reloadError) {
      current = undefined;
    }
    return this.cacheInterpreter.interpretFailure(
      originalError,
      current,
      leasedRecord,
      query,
    );
  }

  private createPeriodKey(toExclusiveUtc: string): string {
    const lastIncludedLocalTime = Date.parse(toExclusiveUtc) - 1 +
      (7 * 60 * 60 * 1000);
    return new Date(lastIncludedLocalTime).toISOString().slice(0, 10);
  }

  private requireNow(): Date {
    const value = this.now();
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
      throw new Error("REPORT_CLOCK_INVALID");
    }
    return value;
  }

  private progress(
    request: IReportRebuildRequest,
    stage: ReportRebuildProgressStage,
  ): void {
    request.onProgress?.(stage);
  }

  private isEtagConflict(error: unknown): boolean {
    return error instanceof Error && error.message === "ETAG_CONFLICT";
  }

}

export default ReportRebuildService;
