import * as ExcelJS from "exceljs";
import { IExcelParseResult, IRawProjectSync, IRawWorklogSync } from "../models/ISyncData";

export default class ExcelParserService {
  /**
   * Phân tích file báo cáo Excel sang cấu trúc dữ liệu thô.
   * @param file File object tải lên từ trình duyệt.
   */
  public async parseFile(file: File): Promise<IExcelParseResult> {
    const errors: string[] = [];
    const projects: IRawProjectSync[] = [];
    const worklogs: IRawWorklogSync[] = [];

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);

      // Tìm sheet năm (ví dụ: "2026", "2025")
      const sheet = workbook.worksheets.find(s => !!s.name.match(/^\d{4}$/));
      if (!sheet) {
        throw new Error("Không tìm thấy sheet năm báo cáo (ví dụ: '2026', '2025')");
      }

      const year = parseInt(sheet.name, 10);
      const rowCount = sheet.rowCount;

      // Duyệt các block 3 dòng bắt đầu từ dòng 3 (bỏ header dòng 1 và 2)
      for (let r = 3; r <= rowCount; r += 3) {
        const rowScope = sheet.getRow(r);
        const rowEffort = sheet.getRow(r + 1);
        const rowDesc = sheet.getRow(r + 2);

        const projCode = this.cleanCellValue(rowScope.getCell(2));
        const projName = this.cleanCellValue(rowScope.getCell(3));

        // Nếu cả mã dự án và tên dự án trống thì bỏ qua block
        if (!projCode && !projName) continue;

        const empCode = this.cleanCellValue(rowScope.getCell(6));
        const role = this.cleanCellValue(rowScope.getCell(7));
        const customer = this.cleanCellValue(rowScope.getCell(8));
        const bu = this.cleanCellValue(rowScope.getCell(9));
        const am = this.cleanCellValue(rowScope.getCell(10));
        const technologies = this.cleanCellValue(rowScope.getCell(11));
        const stage = this.cleanCellValue(rowScope.getCell(12));
        const result = this.cleanCellValue(rowScope.getCell(13));
        const currentProgress = this.cleanCellValue(rowScope.getCell(14));

        // Metadata chung ở các cột cuối
        const nextPlan = this.cleanCellValue(rowScope.getCell(76));
        const risk = this.cleanCellValue(rowScope.getCell(77));
        const recommendation = this.cleanCellValue(rowScope.getCell(78));

        // Đăng ký dự án (loại trừ các mã hoạt động phi dự án)
        if (projCode && projCode !== "HOCTAP" && projCode !== "HOITHAO" && projCode !== "KHAC") {
          const existingProj = projects.find(p => p.code === projCode);
          if (!existingProj) {
            projects.push({
              code: projCode,
              name: projName || projCode,
              description: this.cleanCellValue(rowScope.getCell(4)) || projName,
              startDate: this.parseExcelDate(rowScope.getCell(5).value),
              customer,
              bu,
              am,
              technologies,
              stage,
              result,
              currentProgress,
              creatorEmpCode: empCode,
              creatorRole: role
            });
          }
        }

        // Xác định loại hoạt động
        let activityType: "PROJECT" | "LEARNING" | "SEMINAR" | "OTHER" = "PROJECT";
        if (projCode === "HOCTAP") activityType = "LEARNING";
        else if (projCode === "HOITHAO") activityType = "SEMINAR";
        else if (projCode === "KHAC") activityType = "OTHER";

        // Duyệt các cột tuần từ Tuần 1 (cột 23) đến Tuần 52 (cột 74)
        for (let c = 23; c <= 74; c++) {
          const weekNum = c - 22;
          const effortVal = rowEffort.getCell(c).value;
          let effort = 0;

          if (effortVal !== null && effortVal !== undefined && effortVal !== "") {
            if (typeof effortVal === "number") {
              effort = effortVal;
            } else if (typeof effortVal === "object" && effortVal !== null && "result" in effortVal) {
              effort = parseFloat(String((effortVal as any).result)) || 0;
            } else {
              effort = parseFloat(this.cleanCellValue(rowEffort.getCell(c))) || 0;
            }
          }

          if (effort > 0) {
            const scope = this.cleanCellValue(rowScope.getCell(c));
            const description = this.cleanCellValue(rowDesc.getCell(c));

            worklogs.push({
              empCode,
              role,
              projCode: projCode || (activityType !== "PROJECT" ? projCode : "CHUA_CO_MA"),
              projName,
              activityType,
              week: weekNum,
              year,
              effort,
              scope,
              description,
              stage,
              result,
              currentProgress,
              nextPlan,
              risk,
              recommendation
            });
          }
        }
      }
    } catch (err) {
      console.error("[ExcelParserService] Error parsing file:", err);
      errors.push(`Lỗi khi xử lý file: ${err.message || err}`);
    }

    return {
      fileName: file.name,
      projects,
      worklogs,
      errors
    };
  }

  private cleanCellValue(cell: ExcelJS.Cell): string {
    const val = cell.value;
    if (val === null || val === undefined) return "";
    if (typeof val === "object") {
      if ("richText" in val && Array.isArray(val.richText)) {
        return val.richText.map(t => t.text).join("").trim();
      }
      if ("text" in val && val.text) {
        return String(val.text).trim();
      }
      if ("result" in val && val.result !== undefined) {
        return String(val.result).trim();
      }
      return JSON.stringify(val);
    }
    return String(val).trim();
  }

  private parseExcelDate(val: any): string | null {
    if (!val) return null;
    if (val instanceof Date) return val.toISOString();
    if (typeof val === "string") {
      const parts = val.split(/[\/\-]/);
      if (parts.length === 3) {
        if (parts[2].length === 4) { // dd/mm/yyyy
          return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10)).toISOString();
        } else if (parts[0].length === 4) { // yyyy-mm-dd
          return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)).toISOString();
        }
      }
      const d = new Date(val);
      if (!isNaN(d.getTime())) return d.toISOString();
    }
    return null;
  }
}
