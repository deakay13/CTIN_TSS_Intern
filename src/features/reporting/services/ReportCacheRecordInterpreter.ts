import type { IReportMetrics } from "../domain/models/ReportMetrics";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type {
  IReportResult,
  IReportSummaryRecord,
} from "../domain/models/ReportSummary";
import ReportSummarySerializer from "./ReportSummarySerializer";
import type { IReportDataQuality } from "../domain/models/ReportDataQuality";

export type ReportDashboardLoadResult =
  | {
    readonly state: "ready";
    readonly metrics: IReportMetrics;
    readonly dataQuality: IReportDataQuality;
    readonly record: IReportSummaryRecord;
  }
  | {
    readonly state: "calculating";
    readonly metrics?: IReportMetrics;
    readonly dataQuality?: IReportDataQuality;
    readonly record: IReportSummaryRecord;
  }
  | {
    readonly state: "failed-stale";
    readonly metrics: IReportMetrics;
    readonly dataQuality: IReportDataQuality;
    readonly error?: string;
    readonly record: IReportSummaryRecord;
  }
  | {
    readonly state: "empty";
    readonly error?: string;
    readonly record?: IReportSummaryRecord;
  }
  | {
    readonly state: "invalid";
    readonly error: "CACHE_INVALID";
    readonly record?: IReportSummaryRecord;
  };

export type ReportCachedResult =
  | { readonly ok: true; readonly result: IReportResult | null }
  | { readonly ok: false };

export class ReportCacheRecordInterpreter {
  public constructor(
    private readonly serializer: ReportSummarySerializer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public interpret(
    record: IReportSummaryRecord,
    expectedQuery: IReportQuery,
  ): ReportDashboardLoadResult {
    const parsed = this.parse(record, expectedQuery);
    if (parsed.ok === false) {
      return { state: "invalid", error: "CACHE_INVALID", record };
    }
    const result = parsed.result;
    if (record.buildStatus === "Ready") {
      return result
        ? { state: "ready", metrics: result.metrics, dataQuality: result.dataQuality, record }
        : { state: "invalid", error: "CACHE_INVALID", record };
    }
    if (record.buildStatus === "Calculating") {
      const nowMs = this.now().getTime();
      const isLeaseExpired = record.buildLeaseUntil !== undefined &&
        Date.parse(record.buildLeaseUntil) <= nowMs;
      if (isLeaseExpired) {
        return result
          ? { state: "failed-stale", metrics: result.metrics, dataQuality: result.dataQuality, error: "REPORT_LEASE_EXPIRED", record }
          : { state: "empty", error: "REPORT_LEASE_EXPIRED", record };
      }
      return result
        ? { state: "calculating", metrics: result.metrics, dataQuality: result.dataQuality, record }
        : { state: "calculating", record };
    }
    return result
      ? { state: "failed-stale", metrics: result.metrics, dataQuality: result.dataQuality, record }
      : { state: "empty", error: "REPORT_REBUILD_FAILED", record };
  }

  public parse(
    record: IReportSummaryRecord,
    expectedQuery: IReportQuery,
  ): ReportCachedResult {
    let serialized: string;
    try {
      serialized = JSON.stringify(record.envelope);
    } catch (error) {
      return { ok: false };
    }
    const parsed = this.serializer.deserialize(serialized, {
      expectedQuery,
      buildStatus: record.buildStatus,
    });
    return parsed.ok === true
      ? { ok: true, result: parsed.value.result }
      : { ok: false };
  }

  public interpretFailure(
    originalError: unknown,
    current: IReportSummaryRecord | undefined,
    leased: IReportSummaryRecord,
    expectedQuery: IReportQuery,
  ): ReportDashboardLoadResult {
    const stale = this.validResult(current, expectedQuery) ??
      this.validResult(leased, expectedQuery);
    const error = this.errorCode(originalError);
    if (stale) {
      return {
        state: "failed-stale",
        metrics: stale.metrics,
        dataQuality: stale.dataQuality,
        error,
        record: current ?? leased,
      };
    }
    return { state: "empty", error, record: current ?? leased };
  }

  private validResult(
    record: IReportSummaryRecord | undefined,
    expectedQuery: IReportQuery,
  ): IReportResult | null {
    if (!record) return null;
    const parsed = this.parse(record, expectedQuery);
    return parsed.ok === true ? parsed.result : null;
  }

  private errorCode(error: unknown): string {
    if (!(error instanceof Error)) return "REPORT_REBUILD_FAILED";
    return error.name === "AbortError"
      ? "AbortError"
      : error.message || "REPORT_REBUILD_FAILED";
  }
}

export default ReportCacheRecordInterpreter;
