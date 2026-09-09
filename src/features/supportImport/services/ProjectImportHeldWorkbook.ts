import * as ExcelJS from "exceljs";
import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectImportHeldRow } from "../models/IProjectImportComparison";

export interface IProjectImportHeldWorkbookArtifact {
  fileName: string;
  blob: Blob;
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
}

export class ProjectImportHeldWorkbook {
  public static async create(
    originalFileName: string,
    records: readonly IParsedProjectRecord[],
    heldRows: readonly IProjectImportHeldRow[]
  ): Promise<IProjectImportHeldWorkbookArtifact> {
    if (!heldRows || heldRows.length === 0) {
      throw new Error("Không có dòng tạm giữ nào để xuất.");
    }
    
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Tổng hợp");

    const heldRowMap = new Map<number, string>();
    heldRows.forEach(hr => heldRowMap.set(hr.sourceRow, hr.message));

    // Headers
    worksheet.columns = [
      { header: "Project Code", width: 20 },
      { header: "Project Name", width: 30 },
      { header: "PO", width: 20 },
      { header: "Device Name", width: 30 },
      { header: "Part Number", width: 20 },
      { header: "Serial Number", width: 25 },
      { header: "Customer", width: 30 },
      { header: "Start Date", width: 15 },
      { header: "End Date", width: 15 },
      { header: "Supplier", width: 30 },
      { header: "Start Date Sup", width: 15 },
      { header: "End Date Sup", width: 15 },
      { header: "Customer Warning", width: 20 },
      { header: "Vendor Warning", width: 20 },
      { header: "SN Warranty", width: 20 },
      { header: "Updated Date", width: 15 },
      { header: "Dòng Excel gốc", width: 15 },
      { header: "Lý do tạm giữ", width: 40 },
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFA80000" } };

    records.forEach(record => {
      const sourceRow = record.sourceRow || 0;
      if (!heldRowMap.has(sourceRow)) return;

      const reason = heldRowMap.get(sourceRow);
      
      const r = worksheet.addRow([
        String(record.projectCode || ""),
        String(record.projectName || ""),
        String(record.po || ""),
        String(record.deviceName || ""),
        String(record.partNumber || ""),
        String(record.serialNumber || ""),
        String(record.customer || ""),
        String(record.startDate || ""),
        String(record.endDate || ""),
        String(record.supplier || ""),
        String(record.startDateSup || ""),
        String(record.endDateSup || ""),
        String(record.customerWarning || ""),
        String(record.vendorWarning || ""),
        String(record.snWarranty || ""),
        String(record.updatedDate || ""),
        String(sourceRow),
        String(reason || "")
      ]);

      // ensure all cells are treated as strings and not formulas
      r.eachCell(cell => {
        if (cell.type === ExcelJS.ValueType.Formula) {
          cell.value = cell.text;
        }
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
    const safeName = originalFileName.replace(/\.[^/.]+$/, "");
    
    return {
      fileName: `${safeName}-tam-giu-${stamp}.xlsx`,
      blob: new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    };
  }
}
