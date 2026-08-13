import type * as ExcelJSModule from "exceljs";

import type { IReportExportDataset } from "../domain/models/ReportExport";

export interface IExcelStyleOptions {
  showMetadata?: boolean;
  enableZebraStriping?: boolean;
  enableAutoSum?: boolean;
}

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
    fgColor: { argb: "FFF9FAFB" },
  };

  private readonly summaryRowFill: ExcelJSModule.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE9ECEF" },
  };

  private readonly thinBorder: Partial<ExcelJSModule.Borders> = {
    top: { style: "thin", color: { argb: "FFD9D9D9" } },
    bottom: { style: "thin", color: { argb: "FFD9D9D9" } },
    left: { style: "thin", color: { argb: "FFD9D9D9" } },
    right: { style: "thin", color: { argb: "FFD9D9D9" } },
  };

  private readonly summaryBorder: Partial<ExcelJSModule.Borders> = {
    // Không set top border ở đây nữa để tránh ghi đè với bottom border của dòng dữ liệu cuối cùng
    bottom: { style: "medium", color: { argb: "FF1F4E78" } },
    left: { style: "thin", color: { argb: "FFD9D9D9" } },
    right: { style: "thin", color: { argb: "FFD9D9D9" } },
  };

  public applyStyles(
    worksheet: ExcelJSModule.Worksheet,
    projected: IReportExportDataset,
    reportTitle: string = "BÁO CÁO CHI TIẾT KHỐI LƯỢNG CÔNG VIỆC",
    options: IExcelStyleOptions = { showMetadata: true, enableZebraStriping: true, enableAutoSum: true }
  ): void {
    // Dòng 1: Banner Title
    const titleRow = worksheet.getRow(1);
    titleRow.height = 24;
    const titleCell = titleRow.getCell(1);
    titleCell.value = reportTitle.toUpperCase();
    titleCell.font = { name: "Segoe UI", size: 14, bold: true, color: { argb: "FF1F4E78" } };

    // Dòng 2: Metadata
    const timeStamp = new Date().toLocaleString("vi-VN");
    const metaRow = worksheet.getRow(2);
    metaRow.height = 18;
    const metaCell = metaRow.getCell(1);
    const qualityNote = projected.dataQuality.status === "partial"
      ? ` | Dữ liệu một phần: đã loại ${projected.dataQuality.excludedTicketCount} phiếu có dữ liệu không hợp lệ`
      : "";
    metaCell.value = `Thời gian xuất báo cáo: ${timeStamp} | Hệ thống CTIN-TSS${qualityNote}`;
    metaCell.font = { name: "Segoe UI", size: 9, italic: true, color: { argb: "FF595959" } };

    // Dòng 3: Blank spacing row
    worksheet.getRow(3).height = 12;

    // Dòng 4: Header Bảng
    const headerRow = worksheet.getRow(4);
    headerRow.height = 28;
    projected.columns.forEach((col, idx: number) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = col.label;
      cell.fill = this.navyHeaderFill;
      cell.font = { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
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
        cell.font = { name: "Segoe UI", size: 10 };

        if (options.enableZebraStriping && isEven) {
          cell.fill = this.zebraRowFill;
        }

        if (typeof val === "number") {
          cell.value = val;
          cell.alignment = { vertical: "middle", horizontal: "right" };
          if (col.key.toLowerCase().includes("worklog") || col.key.toLowerCase().includes("time")) {
            cell.numFmt = '#,##0 "phút"';
          } else {
            cell.numFmt = "#,##0";
          }
        } else {
          cell.value = val === undefined || val === null ? "" : String(val);
          cell.alignment = { vertical: "middle", horizontal: colIdx === 1 ? "center" : "left" };
        }
      });

      currentRowIdx++;
    });

    // Dòng Tổng cộng (Total Row)
    if (options.enableAutoSum && projected.rows.length > 0) {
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
            const colLetter = String.fromCharCode(65 + colIdx);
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

    worksheet.views = [{ state: "frozen", ySplit: 4, showGridLines: true }];
  }
}

export default ReportExcelStyleBuilder;
