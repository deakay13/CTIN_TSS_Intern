import type {
  IReportExportArtifact,
  IReportExportDataset,
  IReportExportWriter,
} from "../domain/models/ReportExport";
import type { ReportType } from "../domain/models/ReportSavedView";
import ReportExportPolicy from "../domain/policies/ReportExportPolicy";

export class ReportCsvWriter implements IReportExportWriter {
  public constructor(
    private readonly clock: () => Date = () => new Date(),
    private readonly policy: ReportExportPolicy = new ReportExportPolicy(),
  ) {}

  public async write(reportType: ReportType, dataset: IReportExportDataset): Promise<IReportExportArtifact> {
    const projected = this.policy.project(dataset);
    const rows = [
      projected.columns.map((column) => column.label),
      ...projected.rows.map((row) => projected.columns.map((column) => row[column.key] as string | number | boolean)),
    ];
    const content = `\uFEFF${rows.map((row) => row.map((cell) => this.escape(cell)).join(",")).join("\r\n")}`;

    return {
      fileName: `rep-${this.reportTypeSlug(reportType)}-${this.dateStamp(this.clock())}.csv`,
      mimeType: "text/csv;charset=utf-8",
      bytes: new TextEncoder().encode(content),
    };
  }

  private escape(value: string | number | boolean): string {
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, "\"\"")}"` : text;
  }

  private dateStamp(value: Date): string {
    return `${value.getUTCFullYear()}${this.pad(value.getUTCMonth() + 1)}${this.pad(value.getUTCDate())}`;
  }

  private pad(value: number): string {
    return value < 10 ? `0${value}` : String(value);
  }

  private reportTypeSlug(reportType: ReportType): string {
    switch (reportType) {
      case "Dashboard": return "dashboard";
      case "Workload": return "workload";
      case "Customer": return "customer";
      case "SLA": return "sla";
      default: throw new Error("INVALID_REPORT_EXPORT_TYPE");
    }
  }
}

export default ReportCsvWriter;
