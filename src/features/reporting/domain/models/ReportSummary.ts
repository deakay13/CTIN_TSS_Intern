import type { IReportQuery } from "./ReportQuery";
import type { IReportMetrics } from "./ReportMetrics";

export type ReportBuildStatus = "Ready" | "Calculating" | "Failed";

export interface IReportResult {
  readonly generatedAt: string;
  readonly sourceCounts: {
    readonly tickets: number;
    readonly relatedRows: number;
  };
  readonly metrics: IReportMetrics;
}

export interface IReportSummaryEnvelope {
  readonly schemaVersion: 1;
  readonly query: IReportQuery;
  readonly result: IReportResult | null;
}

export interface IReportSummaryRecord {
  readonly id: number;
  readonly etag: string;
  readonly cacheKey: string;
  readonly periodKey: string;
  readonly buildStatus: ReportBuildStatus;
  readonly buildLeaseUntil?: string;
  readonly buildOwnerEmail?: string;
  readonly modified?: string;
  readonly editorDisplayName?: string;
  readonly envelope: IReportSummaryEnvelope;
}
