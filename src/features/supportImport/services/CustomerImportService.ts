import type {
  CustomerImportField,
  ICustomerImportChange,
  ICustomerImportExisting,
  ICustomerImportPreview,
  ICustomerImportPreviewRow,
  ICustomerImportRepository,
  ICustomerImportResult,
  ICustomerImportResultRow,
  ICustomerImportService,
  ICustomerImportValues,
  IParsedCustomerImportRow,
} from "../models/ICustomerImport";
import * as ExcelJS from "exceljs";
import CustomerImportParser from "./CustomerImportParser";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;

const FIELD_LABELS: Record<CustomerImportField, string> = {
  name: "Tên khách hàng",
  phone: "Số điện thoại",
  email: "Email",
  region: "Khu vực",
  serviceGroup: "Nhóm dịch vụ",
};

const MUTABLE_FIELDS: readonly CustomerImportField[] = ["name", "phone", "email", "region", "serviceGroup"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BOM = String.fromCharCode(0xfeff);

export class CustomerImportService implements ICustomerImportService {
  public constructor(private readonly repository: ICustomerImportRepository) {}

  public async preview(file: File): Promise<ICustomerImportPreview> {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new Error("Tập tin import không được lớn hơn 10 MB.");
    }
    const parsedRows = await CustomerImportParser.parse(file);
    if (parsedRows.length === 0) throw new Error("Tập tin import không có dòng dữ liệu nào.");
    if (parsedRows.length > MAX_IMPORT_ROWS) {
      throw new Error(`Mỗi lần chỉ được import tối đa ${MAX_IMPORT_ROWS} dòng khách hàng.`);
    }

    const [existingCustomers, regionChoices, serviceGroupChoices] = await Promise.all([
      this.repository.listCustomers(),
      this.repository.getRegionChoices(),
      this.repository.getServiceGroupChoices(),
    ]);
    return this.buildPreview(parsedRows, existingCustomers, regionChoices, serviceGroupChoices);
  }

  public buildPreview(
    parsedRows: readonly IParsedCustomerImportRow[],
    existingCustomers: readonly ICustomerImportExisting[],
    regionChoices: readonly string[],
    serviceGroupChoices: readonly string[],
  ): ICustomerImportPreview {
    const existingByCode = new Map(existingCustomers.map((item) => [this.normalizeKey(item.code), item]));
    const existingEmailOwners = this.buildOwnerMap(existingCustomers, "email");
    const existingPhoneOwners = this.buildOwnerMap(existingCustomers, "phone");
    const codeCounts = this.countKeys(parsedRows.map((row) => row.code));
    const regionByKey = new Map(regionChoices.map((value) => [this.normalizeKey(value), value]));
    const serviceGroupByKey = new Map(serviceGroupChoices.map((value) => [this.normalizeKey(value), value]));

    const draftRows = parsedRows.map((source) => {
      const code = source.code.trim().toLocaleUpperCase("vi-VN");
      const existing = existingByCode.get(this.normalizeKey(code));
      const values: ICustomerImportValues = {
        code,
        name: source.name.trim(),
        phone: source.phone.trim(),
        email: source.email.trim(),
        region: this.canonicalChoice(source.region, regionByKey),
        serviceGroup: this.canonicalChoice(source.serviceGroup, serviceGroupByKey),
      };
      const errors = this.validateRow(
        source,
        values,
        existing,
        codeCounts,
        regionByKey,
        serviceGroupByKey,
      );
      const effectiveValues = existing ? this.mergePreservingBlanks(existing, values) : values;
      return { source, existing, values, effectiveValues, errors };
    });

    const importedEmailCounts = this.countKeys(draftRows.map((row) => row.values.email));
    const importedPhoneCounts = this.countKeys(draftRows.map((row) => row.values.phone));

    const rows = draftRows.map<ICustomerImportPreviewRow>(({ source, existing, values, effectiveValues, errors }) => {
      const rowErrors = [...errors];
      this.appendUniqueValueErrors(rowErrors, "Email", values.email, effectiveValues.email, importedEmailCounts, existingEmailOwners, values.code);
      this.appendUniqueValueErrors(rowErrors, "Số điện thoại", values.phone, effectiveValues.phone, importedPhoneCounts, existingPhoneOwners, values.code);
      const changes = existing ? this.getChanges(existing, values) : this.getCreateChanges(values);
      return {
        sourceRow: source.sourceRow,
        status: rowErrors.length > 0 ? "error" : existing ? (changes.length > 0 ? "update" : "unchanged") : "create",
        values: effectiveValues,
        existingId: existing?.id,
        changes,
        errors: rowErrors,
      };
    });

    return {
      rows,
      createCount: rows.filter((row) => row.status === "create").length,
      updateCount: rows.filter((row) => row.status === "update").length,
      unchangedCount: rows.filter((row) => row.status === "unchanged").length,
      errorCount: rows.filter((row) => row.status === "error").length,
    };
  }

  public async execute(
    preview: ICustomerImportPreview,
    onProgress?: (completed: number, total: number) => void,
  ): Promise<ICustomerImportResult> {
    const rows: ICustomerImportResultRow[] = [];
    const total = preview.rows.length;
    for (let index = 0; index < preview.rows.length; index++) {
      const row = preview.rows[index];
      try {
        if (row.status === "error") {
          rows.push({ sourceRow: row.sourceRow, code: row.values.code, status: "skipped", message: row.errors.join("; ") });
        } else if (row.status === "unchanged") {
          rows.push({ sourceRow: row.sourceRow, code: row.values.code, status: "unchanged", message: "Không có trường nào thay đổi." });
        } else if (row.status === "create") {
          await this.repository.createCustomer(row.values);
          rows.push({ sourceRow: row.sourceRow, code: row.values.code, status: "created", message: "Đã tạo mới khách hàng." });
        } else if (row.existingId) {
          await this.repository.updateCustomer(row.existingId, row.changes);
          rows.push({ sourceRow: row.sourceRow, code: row.values.code, status: "updated", message: `Đã cập nhật ${row.changes.length} trường.` });
        } else {
          throw new Error("Không xác định được khách hàng cần cập nhật.");
        }
      } catch (error) {
        rows.push({
          sourceRow: row.sourceRow,
          code: row.values.code,
          status: "failed",
          message: error instanceof Error ? error.message : String(error),
        });
      }
      onProgress?.(index + 1, total);
    }

    return {
      rows,
      successCount: rows.filter((row) => row.status === "created" || row.status === "updated").length,
      failedCount: rows.filter((row) => row.status === "failed").length,
      skippedCount: rows.filter((row) => row.status === "skipped" || row.status === "unchanged").length,
    };
  }

  public buildTemplateCsv(): string {
    return BOM + [
      ["CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "Region", "ServiceGroup"],
      ["KH001", "Công ty mẫu", "0901234567", "lienhe@example.com", "Miền Bắc", "Bảo hành"],
    ].map((row) => row.map(csvCell).join(",")).join("\r\n");
  }

  public async buildTemplateXlsx(): Promise<ArrayBuffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Khách hàng");

    worksheet.columns = [
      { header: "Mã khách hàng", key: "code", width: 18 },
      { header: "Tên khách hàng", key: "name", width: 28 },
      { header: "Số điện thoại", key: "phone", width: 18 },
      { header: "Email", key: "email", width: 26 },
      { header: "Khu vực", key: "region", width: 18 },
      { header: "Nhóm dịch vụ", key: "serviceGroup", width: 20 },
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0078D4" },
    };
    headerRow.alignment = { vertical: "middle", horizontal: "left" };
    headerRow.height = 26;

    const sampleRow = worksheet.addRow({
      code: "KH001",
      name: "Công ty Cổ phần Mẫu",
      phone: "0901234567",
      email: "lienhe@example.com",
      region: "Miền Bắc",
      serviceGroup: "Bảo hành",
    });
    sampleRow.font = { name: "Segoe UI", size: 10 };
    sampleRow.getCell("phone").numFmt = "@";

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as ArrayBuffer;
  }

  public buildResultCsv(result: ICustomerImportResult): string {
    const labels: Record<ICustomerImportResultRow["status"], string> = {
      created: "Đã tạo",
      updated: "Đã cập nhật",
      unchanged: "Không thay đổi",
      skipped: "Bỏ qua",
      failed: "Thất bại",
    };
    return BOM + [
      ["Dòng", "Mã khách hàng", "Kết quả", "Chi tiết"],
      ...result.rows.map((row) => [String(row.sourceRow), row.code, labels[row.status], row.message]),
    ].map((row) => row.map(csvCell).join(",")).join("\r\n");
  }

  private validateRow(
    source: IParsedCustomerImportRow,
    values: ICustomerImportValues,
    existing: ICustomerImportExisting | undefined,
    codeCounts: ReadonlyMap<string, number>,
    regionByKey: ReadonlyMap<string, string>,
    serviceGroupByKey: ReadonlyMap<string, string>,
  ): string[] {
    const errors: string[] = [];
    if (!values.code) errors.push("Mã khách hàng đang trống.");
    if (values.code && (codeCounts.get(this.normalizeKey(values.code)) || 0) > 1) {
      errors.push("Mã khách hàng bị lặp trong tập tin import.");
    }
    if (!existing) {
      if (!values.name) errors.push("Tên khách hàng đang trống.");
      if (!values.email) errors.push("Email đang trống.");
      if (!values.region) errors.push("Khu vực đang trống.");
      if (!values.serviceGroup) errors.push("Nhóm dịch vụ đang trống.");
    }
    if (values.email && !EMAIL_PATTERN.test(values.email)) errors.push("Email không đúng định dạng.");
    if (source.region.trim() && !regionByKey.has(this.normalizeKey(source.region))) {
      errors.push(`Khu vực "${source.region.trim()}" không thuộc danh sách cho phép.`);
    }
    if (source.serviceGroup.trim() && !serviceGroupByKey.has(this.normalizeKey(source.serviceGroup))) {
      errors.push(`Nhóm dịch vụ "${source.serviceGroup.trim()}" không thuộc danh sách cho phép.`);
    }
    return errors;
  }

  private appendUniqueValueErrors(
    errors: string[],
    label: string,
    importedValue: string,
    effectiveValue: string,
    importCounts: ReadonlyMap<string, number>,
    existingOwners: ReadonlyMap<string, string>,
    code: string,
  ): void {
    const importedKey = this.normalizeKey(importedValue);
    if (importedKey && (importCounts.get(importedKey) || 0) > 1) errors.push(`${label} bị lặp trong tập tin import.`);
    const owner = existingOwners.get(this.normalizeKey(effectiveValue));
    if (owner && owner !== this.normalizeKey(code)) errors.push(`${label} đã được sử dụng cho khách hàng ${owner}.`);
  }

  private getChanges(existing: ICustomerImportExisting, imported: ICustomerImportValues): ICustomerImportChange[] {
    return MUTABLE_FIELDS.reduce<ICustomerImportChange[]>((changes, field) => {
      const newValue = imported[field].trim();
      if (!newValue) return changes;
      const oldValue = existing[field] || "";
      const equivalent = field === "email"
        ? this.normalizeKey(oldValue) === this.normalizeKey(newValue)
        : oldValue.trim() === newValue;
      if (!equivalent) changes.push({ field, label: FIELD_LABELS[field], oldValue, newValue });
      return changes;
    }, []);
  }

  private getCreateChanges(values: ICustomerImportValues): ICustomerImportChange[] {
    return MUTABLE_FIELDS.filter((field) => values[field] !== "").map((field) => ({
      field,
      label: FIELD_LABELS[field],
      oldValue: "",
      newValue: values[field],
    }));
  }

  private mergePreservingBlanks(existing: ICustomerImportExisting, imported: ICustomerImportValues): ICustomerImportValues {
    return {
      code: existing.code,
      name: imported.name || existing.name,
      phone: imported.phone || existing.phone,
      email: imported.email || existing.email,
      region: imported.region || existing.region,
      serviceGroup: imported.serviceGroup || existing.serviceGroup,
    };
  }

  private canonicalChoice(value: string, choices: ReadonlyMap<string, string>): string {
    const trimmed = value.trim();
    return trimmed ? (choices.get(this.normalizeKey(trimmed)) || trimmed) : "";
  }

  private buildOwnerMap(
    customers: readonly ICustomerImportExisting[],
    field: "email" | "phone",
  ): Map<string, string> {
    const map = new Map<string, string>();
    customers.forEach((customer) => {
      const key = this.normalizeKey(customer[field]);
      if (key) map.set(key, this.normalizeKey(customer.code));
    });
    return map;
  }

  private countKeys(values: readonly string[]): Map<string, number> {
    const map = new Map<string, number>();
    values.forEach((value) => {
      const key = this.normalizeKey(value);
      if (key) map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }

  private normalizeKey(value: string): string {
    return (value || "").trim().toLocaleLowerCase("vi-VN");
  }
}

function csvCell(value: unknown): string {
  let text = value === undefined || value === null ? "" : String(value);
  if (/^[\t\r\n \f\v]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export default CustomerImportService;
