import type * as ExcelJSModule from "exceljs";

import type {
  IReportExportArtifact,
  IReportExportDataset,
  IReportExportWriter,
} from "../domain/models/ReportExport";
import type { ReportType } from "../domain/models/ReportSavedView";
import ReportExportPolicy from "../domain/policies/ReportExportPolicy";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

export class ReportExcelWriter implements IReportExportWriter {
  public constructor(
    private readonly clock: () => Date = () => new Date(),
    private readonly policy: ReportExportPolicy = new ReportExportPolicy(),
  ) {}

  public async write(reportType: ReportType, dataset: IReportExportDataset): Promise<IReportExportArtifact> {
    const worksheetName = this.assertReportType(reportType);
    const projected = this.policy.project(dataset);

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(worksheetName);
      worksheet.views = [{ state: "frozen", ySplit: 1 }];
      worksheet.addRow(projected.columns.map((column) => column.label));
      projected.rows.forEach((row) => {
        worksheet.addRow(projected.columns.map((column) => row[column.key] as string | number | boolean));
      });

      const buffer = await workbook.xlsx.writeBuffer();
      return {
        fileName: `rep-${this.reportTypeSlug(reportType)}-${this.dateStamp(this.clock())}.xlsx`,
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        bytes: new Uint8Array(buffer as ArrayBuffer),
      };
    } catch (_error) {
      throw new Error("REPORT_EXPORT_WRITE_FAILED");
    }
  }

  private assertReportType(reportType: ReportType): ReportType {
    switch (reportType) {
      case "Dashboard":
      case "Workload":
      case "Customer":
      case "SLA":
        return reportType;
      default:
        throw new Error("INVALID_REPORT_EXPORT_TYPE");
    }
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

  private dateStamp(value: Date): string {
    return `${value.getUTCFullYear()}${this.pad(value.getUTCMonth() + 1)}${this.pad(value.getUTCDate())}`;
  }

  private pad(value: number): string {
    return value < 10 ? `0${value}` : String(value);
  }
}

export default ReportExcelWriter;
