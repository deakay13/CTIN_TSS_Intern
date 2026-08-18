import * as ExcelJS from "exceljs";

export interface IParsedProjectRecord {
  sourceRow?: number;
  id: string;
  projectCode: string;
  projectName: string;
  po: string;
  deviceName: string;
  partNumber: string;
  serialNumber: string;
  customer: string;
  startDate: string;
  endDate: string;
  supplier: string;
  startDateSup: string;
  endDateSup: string;
  customerWarning: string;
  vendorWarning: string;
  snWarranty: string;
}

const FIELD_ALIASES: Record<keyof Omit<IParsedProjectRecord, "sourceRow">, readonly string[]> = {
  id: ["id"], projectCode: ["projectcode"], projectName: ["projectname"], po: ["po"],
  deviceName: ["devicename"], partNumber: ["partnumbet", "partnumber"], serialNumber: ["serialnumber"],
  customer: ["customer"], startDate: ["startdate"], endDate: ["enddate"], supplier: ["supplier"],
  startDateSup: ["startdatesup"], endDateSup: ["enddatesup"], customerWarning: ["customerwarning"],
  vendorWarning: ["vendorwarning"], snWarranty: ["snwarranty"],
};

export class ProjectDataParser {
  public static async parse(file: File): Promise<IParsedProjectRecord[]> {
    if (/\.xlsx$/i.test(file.name)) return this.parseXlsx(file);
    if (/\.csv$/i.test(file.name)) return this.parseCsv(file);
    throw new Error("Chỉ hỗ trợ tập tin .xlsx hoặc .csv.");
  }

  public static getValidationErrors(record: IParsedProjectRecord): string[] {
    const requiredFields: Array<[keyof IParsedProjectRecord, string]> = [
      ["projectCode", "Mã dự án"], ["projectName", "Tên dự án"], ["po", "PO"],
      ["deviceName", "Tên thiết bị"], ["partNumber", "Mã linh kiện"], ["serialNumber", "Số serial"], ["customer", "Khách hàng"], ["supplier", "Vendor"], ["startDate", "Ngày bắt đầu"],
      ["endDate", "Ngày kết thúc"], ["customerWarning", "Cảnh báo khách hàng"], ["vendorWarning", "Cảnh báo vendor"],
    ];
    return requiredFields.filter(([field]) => !record[field]).map(([, label]) => `Thiếu ${label}.`);
  }

  private static async parseXlsx(file: File): Promise<IParsedProjectRecord[]> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const worksheet = workbook.getWorksheet("Tổng hợp");
    if (!worksheet) throw new Error('Không tìm thấy worksheet "Tổng hợp" trong tập tin Excel.');
    const headers = this.rowValues(worksheet.getRow(1).values);
    const rows: unknown[][] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > 1) rows.push(this.rowValues(row.values));
    });
    return this.mapRows(headers, rows);
  }

  private static async parseCsv(file: File): Promise<IParsedProjectRecord[]> {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== "");
    return lines.length === 0 ? [] : this.mapRows(this.splitCsvLine(lines[0]), lines.slice(1).map(line => this.splitCsvLine(line)));
  }

  private static mapRows(headers: readonly unknown[], rows: readonly unknown[][]): IParsedProjectRecord[] {
    const headerIndexes = headers.reduce<Record<string, number>>((indexes, header, index) => {
      const normalized = String(header || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      if (normalized) indexes[normalized] = index;
      return indexes;
    }, {});
    return rows.map((row, index) => {
      const record = { sourceRow: index + 2 } as IParsedProjectRecord;
      (Object.keys(FIELD_ALIASES) as Array<keyof typeof FIELD_ALIASES>).forEach(field => {
        const column = FIELD_ALIASES[field].map(alias => headerIndexes[alias]).find(value => value !== undefined);
        record[field] = column === undefined ? "" : this.toText(row[column]);
      });
      return record;
    });
  }

  private static rowValues(values: unknown): unknown[] { return Array.isArray(values) ? values.slice(1) : []; }

  private static toText(value: unknown): string {
    if (value === undefined || value === null) return "";
    if (value instanceof Date) return this.formatDate(value);
    if (typeof value === "number" && value > 25569) return this.formatDate(new Date((value - 25569) * 86400000));
    if (typeof value === "object" && "text" in (value as object)) return String((value as { text: unknown }).text || "").trim();
    return String(value).trim();
  }

  private static formatDate(value: Date): string {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }

  private static splitCsvLine(line: string): string[] {
    const fields: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let index = 0; index < line.length; index++) {
      const character = line[index];
      if (inQuotes && character === '"' && line[index + 1] === '"') { current += '"'; index++; }
      else if (character === '"') inQuotes = !inQuotes;
      else if (character === "," && !inQuotes) { fields.push(current); current = ""; }
      else current += character;
    }
    fields.push(current);
    return fields;
  }
}
