import type * as ExcelJSModule from "exceljs";

import type {
  IReportExportAdditionalSheet,
  IReportExportDataset,
} from "../domain/models/ReportExport";

type ReportExcelStyleDataset = Pick<
  IReportExportDataset | IReportExportAdditionalSheet,
  "columns" | "rows" | "dataQuality" | "metadata"
>;

export interface IExcelStyleOptions {
  showMetadata?: boolean;
  enableZebraStriping?: boolean;
  enableAutoSum?: boolean;
  enableAutoFilter?: boolean;
  headerStyle?: "navy" | "neutral";
  freezeRows?: number;
  wrapText?: boolean;
  centerTextColumns?: readonly number[];
}

const REPORT_DATE_COLUMN_KEYS = [
  "createdAt",
  "firstResponseAt",
  "resolutionDueAt",
  "resolvedAt",
  "closedAt",
] as const;

const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

export class ReportExcelStyleBuilder {
  private readonly navyHeaderFill: ExcelJSModule.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1F4E78" },
  };

  private readonly groupHeaderFill: ExcelJSModule.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFD9E1F2" },
  };

  private readonly zebraRowFill: ExcelJSModule.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF3F6FA" },
  };

  private readonly neutralZebraRowFill: ExcelJSModule.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF5F5F5" },
  };

  private readonly neutralHeaderFill: ExcelJSModule.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF3F0EB" },
  };

  private readonly summaryRowFill: ExcelJSModule.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFD9EAF7" },
  };

  private readonly thinBorder: Partial<ExcelJSModule.Borders> = {
    top: { style: "thin", color: { argb: "FFD9E2F3" } },
    bottom: { style: "thin", color: { argb: "FFD9E2F3" } },
    left: { style: "thin", color: { argb: "FFD9E2F3" } },
    right: { style: "thin", color: { argb: "FFD9E2F3" } },
  };

  private readonly summaryBorder: Partial<ExcelJSModule.Borders> = {
    // Không set top border ở đây nữa để tránh ghi đè với bottom border của dòng dữ liệu cuối cùng
    bottom: { style: "medium", color: { argb: "FF1F4E78" } },
    left: { style: "thin", color: { argb: "FFD9D9D9" } },
    right: { style: "thin", color: { argb: "FFD9D9D9" } },
  };

  public applyStyles(
    worksheet: ExcelJSModule.Worksheet,
    projected: ReportExcelStyleDataset,
    reportTitle: string = "BÁO CÁO CHI TIẾT KHỐI LƯỢNG CÔNG VIỆC",
    options: IExcelStyleOptions = {},
  ): void {
    const styleOptions: Required<Pick<
      IExcelStyleOptions,
      "showMetadata" | "enableZebraStriping" | "enableAutoSum" | "enableAutoFilter" |
      "headerStyle" | "freezeRows" | "wrapText"
    >> & Pick<IExcelStyleOptions, "centerTextColumns"> = {
      showMetadata: options.showMetadata ?? true,
      enableZebraStriping: options.enableZebraStriping ?? true,
      enableAutoSum: options.enableAutoSum ?? true,
      enableAutoFilter: options.enableAutoFilter ?? false,
      headerStyle: options.headerStyle ?? "navy",
      freezeRows: options.freezeRows ?? 4,
      wrapText: options.wrapText ?? false,
      centerTextColumns: options.centerTextColumns ?? [1],
    };

    // Dòng 1: Banner Title
    const titleRow = worksheet.getRow(1);
    titleRow.height = 24;
    const titleCell = titleRow.getCell(1);
    titleCell.value = reportTitle.toUpperCase();
    titleCell.font = { name: "Segoe UI", size: 14, bold: true, color: { argb: "FF1F4E78" } };

    // Dòng 2: Metadata
    if (styleOptions.showMetadata) {
      const timeStamp = new Date().toLocaleString("vi-VN");
      const metaRow = worksheet.getRow(2);
      metaRow.height = 18;
      const metaCell = metaRow.getCell(1);
      const qualityNote = projected.dataQuality.status === "partial"
        ? ` | Dữ liệu một phần: đã loại ${projected.dataQuality.excludedTicketCount} phiếu có dữ liệu không hợp lệ`
        : "";
      const datasetNote = projected.metadata ? ` | ${projected.metadata}` : "";
      metaCell.value = `Thời gian xuất báo cáo: ${timeStamp} | Hệ thống CTIN-TSS${datasetNote}${qualityNote}`;
      metaCell.font = { name: "Segoe UI", size: 9, italic: true, color: { argb: "FF595959" } };
    }

    // Dòng 3: Blank spacing row
    worksheet.getRow(3).height = 12;

    // Dòng 4: Header Bảng
    const headerRow = worksheet.getRow(4);
    headerRow.height = 28;
    projected.columns.forEach((col, idx: number) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = col.label;
      cell.fill = styleOptions.headerStyle === "neutral" ? this.neutralHeaderFill : this.navyHeaderFill;
      cell.font = styleOptions.headerStyle === "neutral"
        ? { name: "Segoe UI", size: 10, bold: true, color: { argb: "FF1F1F1F" } }
        : { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: idx === 0 ? "left" : "center", wrapText: true };
      cell.border = this.thinBorder;
    });

    // Dòng 5+: Data rows
    let currentRowIdx = 5;
    let currentGroup = "";

    projected.rows.forEach((row, rowIdx: number) => {
      const groupVal = String(row["Loại nhóm"] || row["groupType"] || "");
      
      // Phân nhóm SupportTeam / Engineer
      if (groupVal && groupVal !== currentGroup && (groupVal === "SupportTeam" || groupVal === "Engineer")) {
        currentGroup = groupVal;
        const groupRow = worksheet.getRow(currentRowIdx);
        groupRow.height = 22;
        const groupCell = groupRow.getCell(1);
        groupCell.value = groupVal === "SupportTeam" ? "KHỐI HỖ TRỢ / SUPPORT TEAM" : "KHỐI KỸ SƯ / ENGINEER";
        groupCell.font = { name: "Segoe UI", size: 10, bold: true, color: { argb: "FF1F4E78" } };
        groupCell.fill = this.groupHeaderFill;
        
        // Merge cells for group header
        worksheet.mergeCells(currentRowIdx, 1, currentRowIdx, projected.columns.length);
        currentRowIdx++;
      }

      const dataRow = worksheet.getRow(currentRowIdx);
      dataRow.height = 20;
      const isEven = rowIdx % 2 === 1;

      projected.columns.forEach((col, colIdx: number) => {
        const cell = dataRow.getCell(colIdx + 1);
        const val = row[col.key];
        cell.border = this.thinBorder;
        cell.font = { name: "Segoe UI", size: 10, color: { argb: "FF1F2937" } };

        if (styleOptions.enableZebraStriping && isEven) {
          cell.fill = styleOptions.headerStyle === "neutral"
            ? this.neutralZebraRowFill
            : this.zebraRowFill;
        }

        const reportDate = typeof val === "string"
          ? this.toVietnamExcelDate(col.key, val)
          : undefined;

        if (reportDate) {
          cell.value = reportDate;
          cell.numFmt = "dd/mm/yyyy hh:mm";
          cell.alignment = { vertical: "middle", horizontal: "center" };
        } else if (typeof val === "number") {
          cell.value = val;
          cell.alignment = { vertical: "middle", horizontal: "right" };
          if (col.key.toLowerCase().includes("worklog") || col.key.toLowerCase().includes("time")) {
            cell.numFmt = '#,##0 "phút"';
          } else {
            cell.numFmt = "#,##0";
          }
        } else {
          cell.value = val === undefined || val === null ? "" : String(val);
          const horizontal = styleOptions.centerTextColumns
            ? styleOptions.centerTextColumns.indexOf(colIdx) !== -1
              ? "center"
              : "left"
            : "left";
          cell.alignment = { vertical: "middle", horizontal, wrapText: styleOptions.wrapText };
        }
        if (col.key === "status" || col.key === "slaStatus") {
          this.applyStatusColor(cell, String(val ?? ""));
        }
      });

      currentRowIdx++;
    });

    // Dòng Tổng cộng (Total Row)
    if (styleOptions.enableAutoSum && projected.rows.length > 0) {
      const summaryRow = worksheet.getRow(currentRowIdx);
      summaryRow.height = 24;
      
      projected.columns.forEach((col, colIdx: number) => {
        const cell = summaryRow.getCell(colIdx + 1);
        cell.fill = this.summaryRowFill;
        cell.border = this.summaryBorder;
        cell.font = { name: "Segoe UI", size: 10, bold: true, color: { argb: "FF1F4E78" } };

        if (colIdx === 0) {
          cell.value = "TỔNG CỘNG";
          cell.alignment = { vertical: "middle", horizontal: "left" };
        } else {
          // Check if column contains numbers
          const isNumericCol = projected.rows.some((r) => typeof r[col.key] === "number");
          if (isNumericCol) {
            const colLetter = this.columnLetter(colIdx + 1);
            cell.value = { formula: `SUM(${colLetter}5:${colLetter}${currentRowIdx - 1})` };
            cell.alignment = { vertical: "middle", horizontal: "right" };
            if (col.key.toLowerCase().includes("worklog") || col.key.toLowerCase().includes("time")) {
              cell.numFmt = '#,##0 "phút"';
            } else {
              cell.numFmt = "#,##0";
            }
          } else {
            cell.value = "";
          }
        }
      });
    }

    // Auto-fit Column Widths
    projected.columns.forEach((col, colIdx: number) => {
      let maxLen = col.label.length;
      projected.rows.forEach((r) => {
        const v = r[col.key];
        if (v !== undefined && v !== null) {
          maxLen = Math.max(maxLen, String(v).length);
        }
      });
      const column = worksheet.getColumn(colIdx + 1);
      column.width = Math.min(Math.max(maxLen + 5, 14), 45);
    });

    if (styleOptions.enableAutoFilter) {
      worksheet.autoFilter = `A4:${this.columnLetter(projected.columns.length)}${Math.max(currentRowIdx - 1, 4)}`;
    }

    worksheet.views = [{ state: "frozen", ySplit: styleOptions.freezeRows, showGridLines: true }];
  }

  private applyStatusColor(cell: ExcelJSModule.Cell, status: string): void {
    let colors: readonly [string, string] | undefined;
    switch (status) {
      case "Đã giải quyết": case "Đã đóng": case "Đạt SLA":
      case "Resolved": case "Closed": case "Met":
        colors = ["FFE2F0D9", "FF275317"];
        break;
      case "Đang xử lý": case "Đang đúng hạn":
      case "In Progress": case "On Track":
        colors = ["FFDDEBF7", "FF1F4E78"];
        break;
      case "Đang chờ": case "Có nguy cơ quá hạn":
      case "Waiting": case "At Risk":
        colors = ["FFFFF2CC", "FF7F6000"];
        break;
      case "Đã quá hạn": case "Vi phạm SLA": case "Breached":
        colors = ["FFFCE4D6", "FF9C0006"];
        break;
    }
    if (!colors) return;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors[0] } };
    cell.font = { ...cell.font, color: { argb: colors[1] }, bold: true };
  }

  private toVietnamExcelDate(columnKey: string, value: string): Date | undefined {
    if (REPORT_DATE_COLUMN_KEYS.indexOf(columnKey as typeof REPORT_DATE_COLUMN_KEYS[number]) < 0) {
      return undefined;
    }

    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp)
      ? new Date(timestamp + VIETNAM_UTC_OFFSET_MS)
      : undefined;
  }

  private columnLetter(columnNumber: number): string {
    let number = columnNumber;
    let result = "";
    while (number > 0) {
      const remainder = (number - 1) % 26;
      result = String.fromCharCode(65 + remainder) + result;
      number = Math.floor((number - 1) / 26);
    }
    return result;
  }
}

export default ReportExcelStyleBuilder;
