import type { IReportQuery } from "./ReportQuery";
import type { ReportType } from "./ReportSavedView";
import type { IReportDataQuality } from "./ReportDataQuality";

export const REPORT_EXPORT_FORMATS = ["xlsx", "print"] as const;

export type ReportExportFormat = typeof REPORT_EXPORT_FORMATS[number];

export interface IReportExportColumn {
  readonly key: string;
  readonly label: string;
}

export type ReportExportCell = string | number | boolean | null;

export interface IReportExportAdditionalSheet {
  readonly name: string;
  readonly title: string;
  readonly metadata?: string;
  readonly columns: readonly IReportExportColumn[];
  readonly rows: readonly Readonly<Record<string, ReportExportCell>>[];
  readonly dataQuality: IReportDataQuality;
  readonly kind?: "detail" | "summary";
}

export interface IReportExportDataset {
  readonly columns: readonly IReportExportColumn[];
  readonly rows: readonly Readonly<Record<string, ReportExportCell>>[];
  readonly dataQuality: IReportDataQuality;
  readonly metadata?: string;
  readonly additionalSheets?: readonly IReportExportAdditionalSheet[];
}

export interface IReportExportArtifact {
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

export interface IReportPrintPayload {
  readonly reportType: ReportType;
  readonly query: IReportQuery;
  readonly dataset: IReportExportDataset;
  readonly rowCount: number;
  readonly generatedAtIso: string;
}

export interface IReportExportRequest {
  readonly reportType: ReportType;
  readonly query: IReportQuery;
  readonly format: ReportExportFormat;
}

export interface IReportExportDatasetPort {
  count(
    request: Pick<IReportExportRequest, "reportType" | "query">,
    signal?: AbortSignal,
  ): Promise<number>;
  load(
    request: Pick<IReportExportRequest, "reportType" | "query">,
    signal?: AbortSignal,
  ): Promise<IReportExportDataset>;
}

export interface IReportExportWriter {
  write(
    reportType: ReportType,
    dataset: IReportExportDataset,
  ): Promise<IReportExportArtifact>;
}
