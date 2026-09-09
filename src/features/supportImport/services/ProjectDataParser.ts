import * as ExcelJS from "exceljs";
import { isValidProjectUpdatedDate, normalizeProjectUpdatedDate } from "./ProjectUpdatedDate";
import { formatImportValue, formatSourceRows } from "./ProjectImportMessages";

export interface IParsedProjectRecord {
  sourceRow?: number;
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
  updatedDate: string;
}

type ProjectRecordField = keyof Omit<IParsedProjectRecord, "sourceRow">;

const FIELD_ALIASES: Record<ProjectRecordField, readonly string[]> = {
  projectCode: ["projectcode"], projectName: ["projectname"], po: ["po"],
  deviceName: ["devicename"], partNumber: ["partnumbet", "partnumber"], serialNumber: ["serialnumber"],
  customer: ["customer"], startDate: ["startdate"], endDate: ["enddate"], supplier: ["supplier"],
  startDateSup: ["startdatesup"], endDateSup: ["enddatesup"], customerWarning: ["customerwarning"],
  vendorWarning: ["vendorwarning"], snWarranty: ["snwarranty"],
  // headerIndexes() strips every non-[a-z0-9] character, and Vietnamese diacritics are stripped
  // along with them — so a "Ngày cập nhật" header normalizes to "ngycpnht", not "ngaycapnhat".
  // Both spellings are listed so the column matches whether or not the customer types accents.
  updatedDate: ["updateddate", "updatedate", "lastupdated", "ngaycapnhat", "ngycpnht"],
};

const FIELD_LABELS: Record<ProjectRecordField, string> = {
  projectCode: "Mã dự án", projectName: "Tên dự án", po: "PO", deviceName: "Tên thiết bị",
  partNumber: "Mã linh kiện", serialNumber: "Số serial", customer: "Khách hàng", startDate: "Ngày bắt đầu",
  endDate: "Ngày kết thúc", supplier: "Nhà cung cấp", startDateSup: "Ngày bắt đầu hỗ trợ", endDateSup: "Ngày kết thúc hỗ trợ",
  customerWarning: "Cảnh báo khách hàng", vendorWarning: "Cảnh báo nhà cung cấp", snWarranty: "Bảo hành theo số serial",
  updatedDate: "Ngày cập nhật",
};

export interface IColumnMapping { field: ProjectRecordField; label: string; matchedHeader?: string; }

// SharePoint's Edm.DateTimeOffset only accepts ISO (yyyy-mm-dd or full ISO 8601). A date cell in
// Excel is already converted via formatDate() below, but a date typed as plain text in the
// Vietnamese dd/mm/yyyy convention (e.g. "31/10/2025") reaches here unchanged and gets rejected by
// SharePoint with a cryptic InvalidClientQueryException — normalize it to ISO before that happens.
const DATE_FIELDS: ReadonlySet<ProjectRecordField> = new Set<ProjectRecordField>(["startDate", "endDate", "startDateSup", "endDateSup"]);

export class ProjectDataParser {
  public static async parse(file: File): Promise<IParsedProjectRecord[]> {
    if (/\.xlsx$/i.test(file.name)) return this.parseXlsx(file);
    if (/\.csv$/i.test(file.name)) return this.parseCsv(file);
    throw new Error("Chỉ hỗ trợ tập tin .xlsx hoặc .csv.");
  }

  public static async detectColumnMapping(file: File): Promise<IColumnMapping[]> {
    const headers = /\.xlsx$/i.test(file.name) ? await this.readXlsxHeaders(file)
      : /\.csv$/i.test(file.name) ? await this.readCsvHeaders(file)
      : (() => { throw new Error("Chỉ hỗ trợ tập tin .xlsx hoặc .csv."); })();
    const headerIndexes = this.headerIndexes(headers);
    return (Object.keys(FIELD_ALIASES) as ProjectRecordField[]).map(field => {
      const column = FIELD_ALIASES[field].map(alias => headerIndexes[alias]).find(value => value !== undefined);
      return { field, label: FIELD_LABELS[field], matchedHeader: column === undefined ? undefined : String(headers[column] ?? "").trim() };
    });
  }

  public static getValidationErrors(record: IParsedProjectRecord): string[] {
    const requiredFields: Array<[keyof IParsedProjectRecord, string]> = [
      ["projectName", "Tên dự án"],
    ];
    const location = `Excel, ${formatSourceRows([record.sourceRow || 0])}, dự án ${record.projectCode || "Trống"}`;
    const errors = requiredFields.filter(([field]) => !record[field]).map(([, label]) => `${location}: ${label} đang trống. Vui lòng bổ sung ${label.toLocaleLowerCase("vi-VN")}.`);
    if (!isValidProjectUpdatedDate(record.updatedDate)) {
      errors.push(`${location}: Ngày cập nhật “${formatImportValue(record.updatedDate, "date")}” không hợp lệ. Nhập ngày có thực theo định dạng dd/MM/yyyy hoặc để trống nếu chưa có thông tin.`);
    }
    return errors;
  }

  private static async parseXlsx(file: File): Promise<IParsedProjectRecord[]> {
    const { headers, worksheet } = await this.loadXlsxWorksheet(file);
    const rows: unknown[][] = [];
    const sourceRows: number[] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > 1) { rows.push(this.rowValues(row.values)); sourceRows.push(rowNumber); }
    });
    return this.mapRows(headers, rows, sourceRows);
  }

  private static async parseCsv(file: File): Promise<IParsedProjectRecord[]> {
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((value, index) => ({ value, sourceRow: index + 1 })).filter(line => line.value.trim() !== "");
    return lines.length === 0 ? [] : this.mapRows(this.splitCsvLine(lines[0].value),
      lines.slice(1).map(line => this.splitCsvLine(line.value)), lines.slice(1).map(line => line.sourceRow));
  }

  private static async loadXlsxWorksheet(file: File): Promise<{ headers: unknown[]; worksheet: ExcelJS.Worksheet }> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const worksheet = workbook.getWorksheet("Tổng hợp");
    if (!worksheet) throw new Error('Không tìm thấy worksheet "Tổng hợp" trong tập tin Excel.');
    return { headers: this.rowValues(worksheet.getRow(1).values), worksheet };
  }

  private static async readXlsxHeaders(file: File): Promise<unknown[]> {
    return (await this.loadXlsxWorksheet(file)).headers;
  }

  private static async readCsvHeaders(file: File): Promise<string[]> {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== "");
    return lines.length === 0 ? [] : this.splitCsvLine(lines[0]);
  }

  private static headerIndexes(headers: readonly unknown[]): Record<string, number> {
    return headers.reduce<Record<string, number>>((indexes, header, index) => {
      const normalized = String(header || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      if (normalized) indexes[normalized] = index;
      return indexes;
    }, {});
  }

  private static mapRows(headers: readonly unknown[], rows: readonly unknown[][], sourceRows: readonly number[]): IParsedProjectRecord[] {
    const headerIndexes = this.headerIndexes(headers);
    return rows.map((row, index) => {
      const record = { sourceRow: sourceRows[index] } as IParsedProjectRecord;
      (Object.keys(FIELD_ALIASES) as ProjectRecordField[]).forEach(field => {
        const column = FIELD_ALIASES[field].map(alias => headerIndexes[alias]).find(value => value !== undefined);
        const text = column === undefined ? "" : this.toText(row[column], DATE_FIELDS.has(field) || field === "updatedDate");
        record[field] = field === "updatedDate"
          ? normalizeProjectUpdatedDate(text)
          : DATE_FIELDS.has(field) ? this.normalizeDateText(text) : text;
      });
      return record;
    });
  }

  private static rowValues(values: unknown): unknown[] { return Array.isArray(values) ? values.slice(1) : []; }

  private static toText(value: unknown, isDateField = false): string {
    if (value === undefined || value === null) return "";
    if (value instanceof Date) return this.formatDate(value);
    if (isDateField && typeof value === "number" && value > 25569) return this.formatDate(new Date((value - 25569) * 86400000));
    if (typeof value === "object" && "error" in (value as object)) return "";
    if (typeof value === "object" && "result" in (value as object)) return this.toText((value as { result: unknown }).result, isDateField);
    if (typeof value === "object" && "text" in (value as object)) return String((value as { text: unknown }).text || "").trim();
    // Formula cell with no cached result at all (e.g. depends on an external workbook link
    // that was never recalculated before saving) — treat as blank instead of "[object Object]".
    if (typeof value === "object" && "formula" in (value as object)) return "";
    return String(value).trim();
  }

  private static formatDate(value: Date): string {
    if (isNaN(value.getTime())) return "";
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }

  private static normalizeDateText(value: string): string {
    const trimmed = value.trim();
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
    if (!match) return trimmed;
    const [, day, month, year] = match;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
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
