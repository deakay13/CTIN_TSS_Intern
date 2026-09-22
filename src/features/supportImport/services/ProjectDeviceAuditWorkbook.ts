import * as ExcelJS from "exceljs";
import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectDeviceAuditIssue, IProjectDeviceAuditResult, ProjectDeviceAuditIssueCode } from "./ProjectDeviceAuditService";
import { groupProjectDeviceAuditIssues, projectDeviceAuditGroupDetails, IProjectDeviceAuditReportGroup } from "./ProjectDeviceAuditReportGroups";
import { formatSourceRows } from "./ProjectImportMessages";

interface IReportCategory { label: string; action: string; informational?: boolean; }

const CATEGORIES: Record<ProjectDeviceAuditIssueCode, IReportCategory> = {
  EXCEL_MISSING_SERIAL: { label: "Dòng thiếu số serial", action: "Dòng này được bỏ qua khi nhập; các dòng có serial hợp lệ vẫn được xử lý.", informational: true },
  EXCEL_MISSING_REQUIRED_VALUE: { label: "Thiếu dữ liệu bắt buộc", action: "Bổ sung trường đang trống tại dòng file gốc." },
  EXCEL_ROW_INVALID: { label: "Dữ liệu dòng không hợp lệ", action: "Sửa trực tiếp tại dòng file gốc rồi tải lại; dòng này đang bị tạm giữ khi nhập cho đến khi được sửa." },
  EXCEL_CONFLICT: { label: "Dữ liệu không thống nhất", action: "Lọc đúng mã dự án và SN trong file gốc. Xác minh các giá trị khác nhau và xử lý dòng trùng; chỉ giữ một dòng cho mỗi cặp mã dự án và SN." },
  PROJECT_FIELD_CONFLICT: { label: "Dữ liệu dự án không thống nhất", action: "Lọc theo mã dự án trong file gốc. Các dòng thiết bị của cùng dự án đang ghi khác giá trị cho trường này — thống nhất lại rồi tải lại file gốc." },
  VALUE_MISMATCH: { label: "Khác dữ liệu hệ thống", action: "Đối chiếu hai giá trị, xác minh nguồn đúng trước khi sửa file gốc hoặc dữ liệu hệ thống." },
  SHAREPOINT_VALUE_OVERWRITE: { label: "Lưu khoảng hỗ trợ theo Excel", action: "Có PO: cập nhật ngày không trống trên đúng liên kết PO–thiết bị. Không PO: thêm khoảng lịch sử riêng; giữ các khoảng đã có. Không ghi đè ngày toàn cục của thiết bị.", informational: true },
  SHAREPOINT_MISSING_SERIAL: { label: "Hệ thống thiếu serial", action: "Nhờ người quản lý dữ liệu kiểm tra thiết bị theo ID hệ thống; không tự suy ra dòng file gốc." },
  SHAREPOINT_DEVICE_MISSING: { label: "Thiết bị mới", action: "Chưa có trên hệ thống. Chỉ được tạo khi nhóm dữ liệu đủ điều kiện và nhập thành công.", informational: true },
  SHAREPOINT_MISSING_VALUE: { label: "Bổ sung ô trống hệ thống", action: "Ô trống được bổ sung từ file gốc khi nhập thành công; kiểm tra các lỗi khác của nhóm trước khi nhập.", informational: true },
  SHAREPOINT_ONLY: { label: "Chỉ có trên hệ thống", action: "Không có trong file đang đối soát. Không cần thêm vào file nếu nằm ngoài phạm vi lần nhập này.", informational: true },
  SHAREPOINT_DUPLICATE_SERIAL: { label: "Serial trùng trên hệ thống", action: "Nhờ người quản lý dữ liệu kiểm tra và gộp/xoá thiết bị trùng serial trên SharePoint theo các ID nêu trong chi tiết." },
  SHAREPOINT_DUPLICATE_PROJECT: { label: "Mã dự án trùng trên hệ thống", action: "Nhờ người quản lý dữ liệu kiểm tra và gộp/xoá dự án trùng mã trên SharePoint trước khi đối soát lại." },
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

    // Project-field conflicts (e.g. two different End Dates for one Project Code) span every device row of
    // that project, sometimes thousands. Grouping them per-serial like other issues would flood "Cần xử lý"
    // with one repeated row per device, so they get their own compact, per-project sheet instead.
    const projectConflicts = audit.issues.filter(issue => issue.code === "PROJECT_FIELD_CONFLICT");
    const needsAction = audit.issues.filter(issue => issue.code !== "PROJECT_FIELD_CONFLICT" && !CATEGORIES[issue.code].informational);
    const information = audit.issues.filter(issue => issue.code !== "PROJECT_FIELD_CONFLICT" && CATEGORIES[issue.code].informational);
    const groups = groupProjectDeviceAuditIssues(needsAction, sourceByRow);
    this.addSheet(workbook, "Cần xử lý", originalFileName, groups, sourceByRow);
    this.addOverview(overview, originalFileName, groups, information);
    this.addProjectConflictSheet(workbook, originalFileName, projectConflicts, sourceByRow);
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
    groups: readonly IProjectDeviceAuditReportGroup[], sourceByRow: ReadonlyMap<number, IParsedProjectRecord>,
  ): ExcelJS.Worksheet {
    const sheet = workbook.addWorksheet(name);
    const headers = ["Mã dự án", "SN", "Các dòng file gốc", "Vấn đề cần kiểm tra",
      "Chi tiết theo dòng gốc", "Hướng dẫn xử lý", "ID hệ thống"];
    const widths = [22, 24, 28, 36, 100, 54, 18];
    sheet.columns = widths.map(width => ({ width }));
    sheet.mergeCells("A1:G1");
    sheet.getCell("A1").value = `${name} — File gốc: ${originalFileName}`;
    sheet.getCell("A1").font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF123B61" } };
    sheet.getRow(1).height = 30;
    sheet.mergeCells("A2:G2");
    sheet.getCell("A2").value = "Mỗi dòng là một nhóm mã dự án và SN. Lọc theo mã dự án, mở các dòng file gốc để sửa rồi tải lại file gốc. Không nhập lại báo cáo này.";
    sheet.getRow(2).height = 30;
    sheet.getCell("A2").alignment = { wrapText: true, vertical: "middle" };
    sheet.mergeCells("A3:G3");
    sheet.getRow(HEADER_ROW).values = headers;
    sheet.getRow(HEADER_ROW).height = 32;
    sheet.getRow(HEADER_ROW).eachCell(cell => {
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0078D4" } };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    sheet.views = [{ state: "frozen", xSplit: 3, ySplit: HEADER_ROW, activeCell: "D6" }];

    const sourceRows = new Set(groups.flatMap(group => group.sourceRows));
    sheet.getCell("A3").value = `${groups.length.toLocaleString("vi-VN")} nhóm cần kiểm tra, liên quan ${sourceRows.size.toLocaleString("vi-VN")} dòng file gốc. Các vấn đề cùng mã dự án và SN được gộp trên một dòng.`;
    groups.forEach((group, index) => {
      const issues = Array.from(group.issues.keys());
      const labels = issues.map(issue => issue.field === "ProjectSerial" ? "Trùng SN trong cùng dự án"
        : `${CATEGORIES[issue.code].label}: ${issue.fieldLabel}`);
      const row = sheet.addRow([
        group.projectCode, group.serialNumber, group.sourceRows.join(", ") || "Không có",
        Array.from(new Set(labels)).join("\n"), projectDeviceAuditGroupDetails(group, sourceByRow),
        Array.from(new Set(issues.map(issue => CATEGORIES[issue.code].action))).join("\n\n"),
        Array.from(new Set(issues.filter(issue => issue.sharePointId !== undefined).map(issue => issue.sharePointId))).join(", "),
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
    if (!groups.length) {
      sheet.mergeCells("A6:G6");
      sheet.getCell("A6").value = "Không có mục cần xử lý trong báo cáo đối soát thiết bị.";
      sheet.getRow(6).height = 28;
    }
    sheet.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW + groups.length, column: headers.length } };
    return sheet;
  }

  private static addProjectConflictSheet(
    workbook: ExcelJS.Workbook, originalFileName: string,
    issues: readonly IProjectDeviceAuditIssue[], sourceByRow: ReadonlyMap<number, IParsedProjectRecord>,
  ): void {
    if (!issues.length) return;
    const projectCodeOf = (issue: IProjectDeviceAuditIssue): string =>
      issue.sourceRows.map(row => sourceByRow.get(row)?.projectCode).find(Boolean)?.trim() || "Chưa xác định";

    const sheet = workbook.addWorksheet("Dự án không thống nhất");
    const headers = ["Mã dự án", "Trường dữ liệu", "Các giá trị khác nhau trong Excel", "Số dòng liên quan", "Các dòng file gốc", "Hướng dẫn xử lý"];
    const widths = [22, 24, 50, 18, 30, 54];
    sheet.columns = widths.map(width => ({ width }));
    sheet.mergeCells("A1:F1");
    sheet.getCell("A1").value = `Dự án không thống nhất — File gốc: ${originalFileName}`;
    sheet.getCell("A1").font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF123B61" } };
    sheet.getRow(1).height = 30;
    sheet.mergeCells("A2:F2");
    sheet.getCell("A2").value = "Cùng một mã dự án nhưng các dòng thiết bị trong Excel lại ghi các giá trị khác nhau cho trường này (ví dụ Ngày bắt đầu, Ngày kết thúc dự án). Thống nhất lại giá trị trong file gốc rồi tải lại; không nhập lại báo cáo này.";
    sheet.getCell("A2").alignment = { wrapText: true, vertical: "middle" };
    sheet.getRow(2).height = 40;
    sheet.getRow(HEADER_ROW).values = headers;
    sheet.getRow(HEADER_ROW).height = 32;
    sheet.getRow(HEADER_ROW).eachCell(cell => {
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0078D4" } };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    sheet.views = [{ state: "frozen", ySplit: HEADER_ROW }];
    sheet.getCell("A3").value = `${issues.length.toLocaleString("vi-VN")} trường không thống nhất, thuộc ${new Set(issues.map(projectCodeOf)).size.toLocaleString("vi-VN")} dự án.`;

    const sorted = issues.slice().sort((a, b) => projectCodeOf(a).localeCompare(projectCodeOf(b)) || a.fieldLabel.localeCompare(b.fieldLabel));
    sorted.forEach((issue, index) => {
      const row = sheet.addRow([
        projectCodeOf(issue), issue.fieldLabel, issue.excelValue.split(" | ").join("\n"),
        issue.sourceRows.length, formatSourceRows(issue.sourceRows), CATEGORIES.PROJECT_FIELD_CONFLICT.action,
      ]);
      row.eachCell(cell => {
        cell.numFmt = typeof cell.value === "number" ? "0" : "@";
        cell.font = { name: "Calibri", size: 11, color: { argb: "FF242424" } };
        cell.alignment = { vertical: "top", wrapText: true };
        if (index % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FB" } };
      });
      const valueLines = issue.excelValue.split(" | ").length;
      row.height = Math.min(409, Math.max(32, valueLines * 16 + 8));
    });
    sheet.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW + sorted.length, column: headers.length } };
  }

  private static addOverview(
    sheet: ExcelJS.Worksheet, originalFileName: string, groups: readonly IProjectDeviceAuditReportGroup[],
    information: readonly IProjectDeviceAuditIssue[],
  ): void {
    const projects = new Map<string, { rows: Set<number>; detailCount: number; unknownRows: number; firstRow: number }>();
    const allRows = new Set<number>();
    groups.forEach((entry, index) => {
      const project = entry.projectCode;
      const group = projects.get(project) || { rows: new Set<number>(), detailCount: 0, unknownRows: 0, firstRow: HEADER_ROW + index + 1 };
      entry.sourceRows.forEach(sourceRow => { group.rows.add(sourceRow); allRows.add(sourceRow); });
      if (!entry.sourceRows.length) group.unknownRows++;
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
    sheet.getCell("A3").value = `${allRows.size.toLocaleString("vi-VN")} dòng file gốc cần xử lý. Mỗi dòng chỉ đếm một lần.${unknownRows ? ` Còn ${unknownRows} nhóm chưa rõ dòng gốc.` : ""}`;
    sheet.getRow(HEADER_ROW).values = ["Mã dự án", "Dòng gốc cần xử lý", "Số nhóm cần kiểm tra", "Nhóm chưa rõ dòng gốc", "Mở chi tiết"];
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
      if (issue.code !== "SHAREPOINT_DEVICE_MISSING" && issue.code !== "SHAREPOINT_MISSING_VALUE"
        && issue.code !== "SHAREPOINT_VALUE_OVERWRITE" && issue.code !== "EXCEL_MISSING_SERIAL") return;
      const category = CATEGORIES[issue.code];
      const label = issue.code === "SHAREPOINT_MISSING_VALUE" || issue.code === "SHAREPOINT_VALUE_OVERWRITE"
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
