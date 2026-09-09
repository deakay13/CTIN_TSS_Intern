import * as ExcelJS from "exceljs";
import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectDeviceAuditIssue, IProjectDeviceAuditResult, ProjectDeviceAuditIssueCode } from "./ProjectDeviceAuditService";
import { formatImportValue } from "./ProjectImportMessages";

interface IReportCategory { label: string; action: string; informational?: boolean; }

const CATEGORIES: Record<ProjectDeviceAuditIssueCode, IReportCategory> = {
  EXCEL_MISSING_SERIAL: { label: "Dòng thiếu số serial", action: "Dòng này được bỏ qua khi nhập; các dòng có serial hợp lệ vẫn được xử lý.", informational: true },
  EXCEL_MISSING_REQUIRED_VALUE: { label: "Thiếu dữ liệu bắt buộc", action: "Bổ sung trường đang trống tại dòng file gốc." },
  EXCEL_CONFLICT: { label: "Dữ liệu không thống nhất", action: "Lọc cùng serial trong file gốc, xác minh giá trị đúng và sửa các dòng cho thống nhất." },
  VALUE_MISMATCH: { label: "Khác dữ liệu hệ thống", action: "Đối chiếu hai giá trị, xác minh nguồn đúng trước khi sửa file gốc hoặc dữ liệu hệ thống." },
  SHAREPOINT_MISSING_SERIAL: { label: "Hệ thống thiếu serial", action: "Nhờ người quản lý dữ liệu kiểm tra thiết bị theo ID hệ thống; không tự suy ra dòng file gốc." },
  SHAREPOINT_DEVICE_MISSING: { label: "Thiết bị mới", action: "Chưa có trên hệ thống. Chỉ được tạo khi nhóm dữ liệu đủ điều kiện và nhập thành công.", informational: true },
  SHAREPOINT_MISSING_VALUE: { label: "Bổ sung ô trống hệ thống", action: "Ô trống được bổ sung từ file gốc khi nhập thành công; kiểm tra các lỗi khác của nhóm trước khi nhập.", informational: true },
  SHAREPOINT_ONLY: { label: "Chỉ có trên hệ thống", action: "Không có trong file đang đối soát. Không cần thêm vào file nếu nằm ngoài phạm vi lần nhập này.", informational: true },
};

// Audit field identifiers are mapped at the report boundary, never in the Page or ViewModel.
const SOURCE_FIELDS: Record<string, keyof IParsedProjectRecord> = {
  DeviceCode: "serialNumber", SerialNumber: "serialNumber", SerialNumberNormalized: "serialNumber",
  DeviceName: "deviceName", PartNumber: "partNumber", VendorId: "supplier",
  SupportStartAt: "startDateSup", SupportEndAt: "endDateSup",
};

const MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" as const;
const HEADER_ROW = 5;

export interface IProjectDeviceAuditWorkbookArtifact {
  fileName: string;
  mimeType: typeof MIME_TYPE;
  blob: Blob;
}

/** A reading aid for correcting the original file; this workbook is not an import template. */
export class ProjectDeviceAuditWorkbook {
  public static async create(
    originalFileName: string,
    records: readonly IParsedProjectRecord[],
    audit: IProjectDeviceAuditResult,
  ): Promise<IProjectDeviceAuditWorkbookArtifact> {
    const workbook = new ExcelJS.Workbook();
    const overview = workbook.addWorksheet("Tổng quan");
    const sourceByRow = new Map<number, IParsedProjectRecord>();
    records.forEach(record => { if (record.sourceRow) sourceByRow.set(record.sourceRow, record); });

    const needsAction = audit.issues.filter(issue => !CATEGORIES[issue.code].informational);
    const information = audit.issues.filter(issue => CATEGORIES[issue.code].informational);
    const actionSheet = this.addSheet(workbook, "Cần xử lý", originalFileName, needsAction, sourceByRow);
    this.addOverview(overview, actionSheet, originalFileName, needsAction.length > 0, information);
    workbook.views = [{ x: 0, y: 0, width: 1200, height: 800, visibility: "visible", activeTab: 0, firstSheet: 0 }];

    const buffer = await workbook.xlsx.writeBuffer();
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
    return {
      fileName: `doi-soat-thiet-bi-${stamp}.xlsx`,
      mimeType: MIME_TYPE,
      blob: new Blob([buffer], { type: MIME_TYPE }),
    };
  }

  private static addSheet(
    workbook: ExcelJS.Workbook, name: string, originalFileName: string,
    issues: readonly IProjectDeviceAuditIssue[], sourceByRow: ReadonlyMap<number, IParsedProjectRecord>,
  ): ExcelJS.Worksheet {
    const sheet = workbook.addWorksheet(name);
    const headers = ["Dòng file gốc", "Mã dự án", "Serial", "Nội dung cần xử lý",
      "Hướng dẫn xử lý", "Trường dữ liệu", "Giá trị trong file gốc", "Giá trị hệ thống", "ID hệ thống", "Chi tiết đối soát"];
    const widths = [16, 22, 24, 27, 50, 24, 34, 32, 15, 70];
    sheet.columns = widths.map(width => ({ width }));
    sheet.mergeCells("A1:J1");
    sheet.getCell("A1").value = `${name} — File gốc: ${originalFileName}`;
    sheet.getCell("A1").font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF123B61" } };
    sheet.getRow(1).height = 30;
    sheet.mergeCells("A2:J2");
    sheet.getCell("A2").value = "Lọc theo mã dự án hoặc serial, mở đúng dòng trong file gốc để sửa, rồi tải lại file gốc lên hệ thống. Không nhập lại báo cáo này.";
    sheet.getRow(2).height = 30;
    sheet.getCell("A2").alignment = { wrapText: true, vertical: "middle" };
    sheet.mergeCells("A3:J3");
    sheet.getRow(HEADER_ROW).values = headers;
    sheet.getRow(HEADER_ROW).height = 32;
    sheet.getRow(HEADER_ROW).eachCell(cell => {
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0078D4" } };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    sheet.views = [{ state: "frozen", xSplit: 3, ySplit: HEADER_ROW, activeCell: "D6" }];

    // One source row per line makes sorting/filtering and matching conflicting values unambiguous.
    const entries = issues.flatMap(issue => {
      const rows = Array.from(new Set(issue.sourceRows.filter(row => row > 0)));
      return (rows.length ? rows : [0]).map(sourceRow => ({ issue, sourceRow }));
    }).sort((a, b) => (a.sourceRow || Number.MAX_SAFE_INTEGER) - (b.sourceRow || Number.MAX_SAFE_INTEGER)
      || a.issue.serialNumber.localeCompare(b.issue.serialNumber)
      || a.issue.fieldLabel.localeCompare(b.issue.fieldLabel));

    sheet.getCell("A3").value = `${issues.length.toLocaleString("vi-VN")} mục đối soát; ${entries.length.toLocaleString("vi-VN")} dòng chi tiết. Một dòng file gốc có thể có nhiều mục.`;
    entries.forEach(({ issue, sourceRow }, index) => {
      const source = sourceByRow.get(sourceRow);
      const recordField = SOURCE_FIELDS[issue.field];
      const sourceValue = source && recordField ? String(source[recordField] || "") : issue.excelValue;
      const isDate = issue.field === "SupportStartAt" || issue.field === "SupportEndAt";
      const formatValue = (value: string): string => formatImportValue(value, isDate ? "date" : undefined);
      const category = CATEGORIES[issue.code];
      const row = sheet.addRow([
        sourceRow || "Không có", source?.projectCode || "Chưa xác định", issue.serialNumber || "Trống",
        category.label, category.action, issue.fieldLabel, formatValue(sourceValue),
        formatValue(issue.sharePointValue), issue.sharePointId ?? "", issue.message,
      ]);
      let lines = 2;
      row.eachCell(cell => {
        // All source strings stay text (including leading zeroes and formula-like serials).
        cell.numFmt = typeof cell.value === "number" ? "0" : "@";
        cell.font = { name: "Calibri", size: 11, color: { argb: "FF242424" } };
        cell.alignment = { vertical: "top", wrapText: true };
        if (index % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FB" } };
        const width = (widths[Number(cell.col) - 1] - 2) * 0.85;
        // Explicit newlines consume separate lines too; max(paragraph lengths) clipped conflict details.
        const cellLines = cell.text.split(/\r\n|\r|\n/).reduce((sum, line) =>
          sum + Math.max(1, Math.ceil(line.length / width)), 0);
        lines = Math.max(lines, cellLines);
      });
      row.height = Math.min(409, lines * 16 + 8);
    });
    if (!entries.length) {
      sheet.mergeCells("A6:J6");
      sheet.getCell("A6").value = "Không có mục cần xử lý trong báo cáo đối soát thiết bị.";
      sheet.getRow(6).height = 28;
    }
    sheet.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: Math.max(HEADER_ROW, HEADER_ROW + entries.length), column: headers.length } };
    return sheet;
  }

  private static addOverview(
    sheet: ExcelJS.Worksheet, details: ExcelJS.Worksheet, originalFileName: string, hasIssues: boolean,
    information: readonly IProjectDeviceAuditIssue[],
  ): void {
    const projects = new Map<string, { rows: Set<number>; detailCount: number; unknownRows: number; firstRow: number }>();
    const allRows = new Set<number>();
    if (hasIssues) details.eachRow((row, index) => {
      if (index <= HEADER_ROW) return;
      const project = row.getCell(2).text;
      const group = projects.get(project) || { rows: new Set<number>(), detailCount: 0, unknownRows: 0, firstRow: index };
      const sourceRow = row.getCell(1).value;
      if (typeof sourceRow === "number") { group.rows.add(sourceRow); allRows.add(sourceRow); }
      else group.unknownRows++;
      group.detailCount++;
      projects.set(project, group);
    });
    sheet.columns = [28, 24, 24, 26, 28].map(width => ({ width }));
    sheet.mergeCells("A1:E1");
    sheet.getCell("A1").value = `Tổng quan đối soát — ${originalFileName}`;
    sheet.getCell("A1").font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF123B61" } };
    sheet.getRow(1).height = 32;
    sheet.mergeCells("A2:E2");
    sheet.getCell("A2").value = "Chọn dự án, mở chi tiết rồi lọc cột Mã dự án. Sửa trong file gốc và tải lại file gốc; không nhập báo cáo này.";
    sheet.getRow(2).height = 36;
    sheet.getCell("A2").alignment = { wrapText: true, vertical: "middle" };
    sheet.mergeCells("A3:E3");
    const unknownRows = Array.from(projects.values()).reduce((sum, group) => sum + group.unknownRows, 0);
    sheet.getCell("A3").value = `${allRows.size.toLocaleString("vi-VN")} dòng file gốc cần xử lý. Mỗi dòng chỉ đếm một lần.${unknownRows ? ` Còn ${unknownRows} mục chưa rõ dòng gốc.` : ""}`;
    sheet.getRow(HEADER_ROW).values = ["Mã dự án", "Dòng gốc cần xử lý", "Số mục chi tiết", "Mục chưa rõ dòng gốc", "Mở chi tiết"];
    sheet.getRow(HEADER_ROW).height = 32;
    sheet.getRow(HEADER_ROW).eachCell(cell => {
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0078D4" } };
      cell.alignment = { wrapText: true, vertical: "middle" };
    });
    Array.from(projects.entries()).sort((a, b) => b[1].rows.size - a[1].rows.size || a[0].localeCompare(b[0])).forEach(([project, group], index) => {
      const row = sheet.addRow([project, group.rows.size, group.detailCount, group.unknownRows,
        { text: "Đến dòng chi tiết đầu tiên", hyperlink: `#'Cần xử lý'!A${group.firstRow}` }]);
      row.height = 32;
      row.eachCell(cell => {
        cell.font = { name: "Calibri", size: 11 };
        cell.alignment = { wrapText: true, vertical: "middle" };
        cell.numFmt = typeof cell.value === "number" ? "#,##0" : "@";
        if (index % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FB" } };
      });
      row.getCell(5).font = { name: "Calibri", size: 11, color: { argb: "FF0078D4" }, underline: true };
    });
    if (!projects.size) {
      sheet.mergeCells("A6:E6");
      sheet.getCell("A6").value = "Không có mục cần xử lý trong báo cáo đối soát thiết bị.";
      sheet.getRow(6).height = 30;
    }
    sheet.views = [{ state: "frozen", ySplit: HEADER_ROW }];
    sheet.autoFilter = { from: "A5", to: `E${HEADER_ROW + projects.size}` };
    this.addAutomaticImportSummary(sheet, information, HEADER_ROW + Math.max(projects.size, 1) + 2);
  }

  private static addAutomaticImportSummary(
    sheet: ExcelJS.Worksheet, information: readonly IProjectDeviceAuditIssue[], startRow: number,
  ): void {
    const summaries = new Map<string, { label: string; action: string; count: number }>();
    information.forEach(issue => {
      if (issue.code !== "SHAREPOINT_DEVICE_MISSING" && issue.code !== "SHAREPOINT_MISSING_VALUE" && issue.code !== "EXCEL_MISSING_SERIAL") return;
      const category = CATEGORIES[issue.code];
      const label = issue.code === "SHAREPOINT_MISSING_VALUE"
        ? `${category.label} — ${issue.fieldLabel}`
        : category.label;
      const existing = summaries.get(label);
      if (existing) existing.count += 1;
      else summaries.set(label, { label, action: category.action, count: 1 });
    });
    if (!summaries.size) return;

    sheet.mergeCells(`A${startRow}:E${startRow}`);
    sheet.getCell(`A${startRow}`).value = "Kết quả tự xử lý khi nhập";
    sheet.getCell(`A${startRow}`).font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF123B61" } };
    sheet.getRow(startRow).height = 28;
    const headerRow = startRow + 1;
    sheet.mergeCells(`C${headerRow}:E${headerRow}`);
    sheet.getRow(headerRow).values = ["Thông tin", "Số lượng", "Kết quả dự kiến"];
    sheet.getRow(headerRow).height = 28;
    sheet.getRow(headerRow).eachCell(cell => {
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0078D4" } };
      cell.alignment = { wrapText: true, vertical: "middle" };
    });
    Array.from(summaries.values()).forEach((summary, index) => {
      const rowNumber = headerRow + index + 1;
      sheet.mergeCells(`C${rowNumber}:E${rowNumber}`);
      sheet.getRow(rowNumber).values = [summary.label, summary.count, summary.action];
      sheet.getRow(rowNumber).height = 64;
      sheet.getRow(rowNumber).eachCell(cell => {
        cell.font = { name: "Calibri", size: 11, color: { argb: "FF242424" } };
        cell.alignment = { wrapText: true, vertical: "top" };
        cell.numFmt = typeof cell.value === "number" ? "#,##0" : "@";
        if (index % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FB" } };
      });
    });
  }
}
