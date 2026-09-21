import type * as ExcelJSModule from "exceljs";

import type {
  IReportExportArtifact,
  IReportExportDataset,
  IReportExportWriter,
} from "../domain/models/ReportExport";
import type { ReportType } from "../domain/models/ReportSavedView";
import ReportExportPolicy from "../domain/policies/ReportExportPolicy";
import ReportExcelStyleBuilder from "./ReportExcelStyleBuilder";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

export class ReportExcelWriter implements IReportExportWriter {
  public constructor(
    private readonly clock: () => Date = () => new Date(),
    private readonly policy: ReportExportPolicy = new ReportExportPolicy(),
    private readonly styleBuilder: ReportExcelStyleBuilder = new ReportExcelStyleBuilder(),
  ) {}

  public async write(reportType: ReportType, dataset: IReportExportDataset): Promise<IReportExportArtifact> {
    const worksheetName = this.assertReportType(reportType);
    const projected = this.policy.project(dataset);

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(worksheetName);
      
      const reportTitle = this.reportTypeTitle(reportType);
      this.styleBuilder.applyStyles(worksheet, projected, reportTitle);

      (projected.additionalSheets ?? []).forEach((additionalSheet) => {
        const detailWorksheet = workbook.addWorksheet(additionalSheet.name);
        this.styleBuilder.applyStyles(
          detailWorksheet,
          additionalSheet,
          additionalSheet.title,
          {
            enableAutoSum: false,
            enableAutoFilter: additionalSheet.kind === "detail",
            headerStyle: "navy",
            freezeRows: 4,
            wrapText: additionalSheet.kind === "detail",
            centerTextColumns: [],
          },
        );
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
      case "SlaRisk":
        return reportType;
      default:
        throw new Error("INVALID_REPORT_EXPORT_TYPE");
    }
  }

  private reportTypeTitle(reportType: ReportType): string {
    switch (reportType) {
      case "Dashboard": return "BÁO CÁO TỔNG QUAN HỆ THỐNG";
      case "Workload": return "BÁO CÁO PHÂN CÔNG & KHỐI LƯỢNG CÔNG VIỆC";
      case "Customer": return "BÁO CÁO KHÁCH HÀNG & DỰ ÁN";
      case "SLA": return "BÁO CÁO DIỄN BIẾN & RỦI RỌ SLA";
      case "SlaRisk": return "BÁO CÁO NGUY CƠ VI PHẠM SLA";
      default: return "BÁO CÁO CHI TIẾT";
    }
  }

  private reportTypeSlug(reportType: ReportType): string {
    switch (reportType) {
      case "Dashboard": return "dashboard";
      case "Workload": return "workload";
      case "Customer": return "customer";
      case "SLA": return "sla";
      case "SlaRisk": return "sla-risk";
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
