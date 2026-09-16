import * as ExcelJS from "exceljs";

import type { IParsedCustomerImportRow } from "../models/ICustomerImport";

type CustomerImportColumn = keyof Omit<IParsedCustomerImportRow, "sourceRow">;

const COLUMN_ALIASES: Record<CustomerImportColumn, readonly string[]> = {
  code: ["customercode", "makhachhang", "makh"],
  name: ["customername", "tenkhachhang", "tenkh"],
  phone: ["customerphone", "sodienthoai", "dienthoai", "sdt"],
  email: ["customeremail", "emailkhachhang", "email"],
  region: ["region", "khuvuc"],
  serviceGroup: ["servicegroup", "nhomdichvu"],
};

export class CustomerImportParser {
  public static async parse(file: File): Promise<IParsedCustomerImportRow[]> {
    if (/\.xlsx$/i.test(file.name)) return this.parseXlsx(file);
    if (/\.csv$/i.test(file.name)) return this.parseCsv(file);
    throw new Error("Chỉ hỗ trợ tập tin .xlsx hoặc .csv.");
  }

  private static async parseXlsx(file: File): Promise<IParsedCustomerImportRow[]> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const worksheet = workbook.getWorksheet("Khách hàng") || workbook.worksheets[0];
    if (!worksheet) throw new Error("Tập tin Excel không có worksheet dữ liệu.");
    const headers = this.rowValues(worksheet.getRow(1).values);
    const rows: unknown[][] = [];
    const sourceRows: number[] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > 1) {
        rows.push(this.rowValues(row.values));
        sourceRows.push(rowNumber);
      }
    });
    return this.mapRows(headers, rows, sourceRows);
  }

  private static async parseCsv(file: File): Promise<IParsedCustomerImportRow[]> {
    const text = await file.text();
    const lines = text
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((value, index) => ({ value, sourceRow: index + 1 }))
      .filter((line) => line.value.trim() !== "");
    if (lines.length === 0) return [];
    return this.mapRows(
      this.splitCsvLine(lines[0].value),
      lines.slice(1).map((line) => this.splitCsvLine(line.value)),
      lines.slice(1).map((line) => line.sourceRow),
    );
  }

  private static mapRows(
    headers: readonly unknown[],
    rows: readonly unknown[][],
    sourceRows: readonly number[],
  ): IParsedCustomerImportRow[] {
    const headerIndexes = this.headerIndexes(headers);
    const codeColumn = COLUMN_ALIASES.code.map((alias) => headerIndexes[alias]).find((value) => value !== undefined);
    if (codeColumn === undefined) {
      throw new Error('Không tìm thấy cột "CustomerCode" trong tập tin import.');
    }

    return rows.map((row, index) => {
      const valueFor = (field: CustomerImportColumn): string => {
        const column = COLUMN_ALIASES[field].map((alias) => headerIndexes[alias]).find((value) => value !== undefined);
        return column === undefined ? "" : this.toText(row[column]);
      };
      return {
        sourceRow: sourceRows[index],
        code: valueFor("code").toLocaleUpperCase("vi-VN"),
        name: valueFor("name"),
        phone: valueFor("phone"),
        email: valueFor("email"),
        region: valueFor("region"),
        serviceGroup: valueFor("serviceGroup"),
      };
    }).filter((row) => Object.keys(COLUMN_ALIASES).some((field) => row[field as CustomerImportColumn] !== ""));
  }

  private static headerIndexes(headers: readonly unknown[]): Record<string, number> {
    return headers.reduce<Record<string, number>>((indexes, header, index) => {
      const normalized = this.normalizeHeader(String(header || ""));
      if (normalized) indexes[normalized] = index;
      return indexes;
    }, {});
  }

  private static normalizeHeader(value: string): string {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  }

  private static rowValues(values: unknown): unknown[] {
    return Array.isArray(values) ? values.slice(1) : [];
  }

  private static toText(value: unknown): string {
    if (value === undefined || value === null) return "";
    if (typeof value === "object" && "error" in (value as object)) return "";
    if (typeof value === "object" && "result" in (value as object)) {
      return this.toText((value as { result: unknown }).result);
    }
    if (typeof value === "object" && "text" in (value as object)) {
      return String((value as { text: unknown }).text || "").trim();
    }
    if (typeof value === "object" && "formula" in (value as object)) return "";
    return String(value).trim();
  }

  private static splitCsvLine(line: string): string[] {
    const fields: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let index = 0; index < line.length; index++) {
      const character = line[index];
      if (inQuotes && character === '"' && line[index + 1] === '"') {
        current += '"';
        index++;
      } else if (character === '"') {
        inQuotes = !inQuotes;
      } else if (character === "," && !inQuotes) {
        fields.push(current);
        current = "";
      } else {
        current += character;
      }
    }
    fields.push(current);
    return fields;
  }
}

export default CustomerImportParser;
