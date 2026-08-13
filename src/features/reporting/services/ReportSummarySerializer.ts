import type {
  IReportResult,
  IReportSummaryEnvelope,
  ReportBuildStatus,
} from "../domain/models/ReportSummary";
import type { IReportMetrics } from "../domain/models/ReportMetrics";
import type { IReportQuery } from "../domain/models/ReportQuery";
import ReportQueryService, { isSupportedUtcIsoInstant } from "./ReportQueryService";
import {
  createNotEvaluatedReportDataQuality,
  readReportDataQuality,
} from "../domain/models/ReportDataQuality";

export interface IReportSummaryDeserializeContext {
  readonly expectedQuery: IReportQuery;
  readonly buildStatus: ReportBuildStatus;
}

export type ReportSummaryParseResult =
  | { readonly ok: true; readonly value: IReportSummaryEnvelope }
  | { readonly ok: false; readonly code: "CACHE_INVALID"; readonly message: string };

const METRIC_FIELDS: readonly (keyof IReportMetrics)[] = [
  "new", "open", "inProgress", "waiting", "resolved", "closed", "critical", "unassigned", "atRisk", "breached",
];

export class ReportSummarySerializer {
  public deserialize(
    serialized: string,
    context: IReportSummaryDeserializeContext,
  ): ReportSummaryParseResult {
    try {
      if (typeof serialized !== "string" || !this.isBuildStatus(context?.buildStatus)) {
        return this.invalid("Report summary input is invalid.");
      }

      const candidate: unknown = JSON.parse(serialized);
      if (!this.isRecord(candidate) || candidate.schemaVersion !== 1 || !this.isRecord(candidate)) {
        return this.invalid("Report summary schema version is unsupported.");
      }

      const queryService = new ReportQueryService();
      const expectedQuery = queryService.normalize(context.expectedQuery);
      const envelopeQuery = queryService.normalize(candidate.query as IReportQuery);
      if (!this.queriesMatch(expectedQuery, envelopeQuery)) {
        return this.invalid("Report summary query does not match the requested query.");
      }

      const result = this.readResult(candidate.result);
      if (context.buildStatus === "Ready" && result === null) {
        return this.invalid("Ready report summaries require a result.");
      }

      return {
        ok: true,
        value: { schemaVersion: 1, query: envelopeQuery, result },
      };
    } catch (error) {
      return this.invalid(error instanceof Error ? error.message : "Report summary is malformed.");
    }
  }

  private readResult(value: unknown): IReportResult | null {
    if (value === null) return null;
    if (!this.isRecord(value) || !isSupportedUtcIsoInstant(value.generatedAt) || !this.isRecord(value.sourceCounts) ||
      !this.isNonNegativeFinite(value.sourceCounts.tickets) ||
      !this.isNonNegativeFinite(value.sourceCounts.relatedRows) || !this.isRecord(value.metrics)) {
      throw new Error("Report summary result is malformed.");
    }

    const rawMetrics = value.metrics as Record<string, unknown>;
    const metrics = {} as Record<keyof IReportMetrics, number>;
    METRIC_FIELDS.forEach((field) => {
      const metric = rawMetrics[field];
      if (!this.isNonNegativeFinite(metric)) {
        throw new Error(`Report summary metric '${field}' is invalid.`);
      }
      metrics[field] = metric;
    });

    return {
      generatedAt: value.generatedAt,
      sourceCounts: {
        tickets: value.sourceCounts.tickets,
        relatedRows: value.sourceCounts.relatedRows,
      },
      metrics: metrics as IReportMetrics,
      dataQuality: value.dataQuality === undefined
        ? createNotEvaluatedReportDataQuality()
        : readReportDataQuality(value.dataQuality),
    };
  }

  private queriesMatch(left: IReportQuery, right: IReportQuery): boolean {
    return JSON.stringify(left) === JSON.stringify(right);
  }

  private isBuildStatus(value: unknown): value is ReportBuildStatus {
    return value === "Ready" || value === "Calculating" || value === "Failed";
  }

  private isNonNegativeFinite(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private invalid(message: string): ReportSummaryParseResult {
    return { ok: false, code: "CACHE_INVALID", message };
  }
}

export default ReportSummarySerializer;
