import type * as ExcelJSModule from "exceljs";

import {
  EMPLOYEE_CAPABILITY_LEVELS,
  EMPLOYEE_CAPABILITY_REGIONS,
  type EmployeeCapabilityLevel,
  type EmployeeCapabilityRegion,
  type IEmployeeCapabilityDraft,
  type IEmployeeCapabilityImportArtifact,
  type IEmployeeCapabilityImportIssue,
  type IEmployeeCapabilityImportPreview,
  type IEmployeeCapabilityImportPreviewRow,
  type IEmployeeCapabilitySnapshot,
} from "../domain/models/EmployeeCapability";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

const IMPORT_SHEET = "Nhập năng lực";
const CATALOG_SHEET = "Danh mục";
const INSTRUCTION_MARKER = "[HƯỚNG DẪN]";
const EMPLOYEE_SELECTION_SEPARATOR = " — ";
const INPUT_GUIDANCE = "HƯỚNG DẪN NHẬP DỮ LIỆU: Bắt đầu từ dòng 3. Mỗi dòng là một năng lực của một nhân viên. Chọn nhân viên theo Họ tên — Mã NV; chọn các giá trị danh mục từ danh sách có sẵn. Ngày dùng dd/mm/yyyy.";
const MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" as const;
const MAX_IMPORT_ROWS = 5000;

const COLUMNS = [
  { key: "employeeCode", header: "Nhân viên (Họ tên — Mã NV)", width: 34 },
  { key: "domainTitle", header: "Lĩnh vực", width: 24 },
  { key: "specializationCode", header: "Mã chuyên môn", width: 20 },
  { key: "technologyCode", header: "Mã công nghệ", width: 20 },
  { key: "maxSupportLevel", header: "Mức hỗ trợ", width: 16 },
  { key: "region", header: "Khu vực", width: 18 },
  { key: "effectiveFrom", header: "Ngày bắt đầu", width: 18 },
  { key: "effectiveTo", header: "Ngày kết thúc", width: 18 },
  { key: "status", header: "Trạng thái", width: 20 },
] as const;

type ColumnKey = typeof COLUMNS[number]["key"];
type CellValue = ExcelJSModule.Cell["value"];

const LEGACY_COLUMN_HEADERS: Partial<Record<ColumnKey, readonly string[]>> = {
  employeeCode: ["Mã nhân viên"],
};

const normalizeText = (value: string): string => {
  const normalized = typeof value.normalize === "function" ? value.normalize("NFD") : value;
  return normalized
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[\u00a0\u200B\uFEFF]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
};

const textOf = (value: CellValue): string => {
  if (value === undefined || value === null) return "";
  if (value instanceof Date) return "";
  if (typeof value === "object") {
    if ("formula" in value) return "";
    if ("text" in value) return String(value.text || "").trim();
    if ("richText" in value) return value.richText.map((entry) => entry.text).join("").trim();
  }
  return String(value).trim();
};

const employeeSelectionOf = (title: string, employeeCode: string): string => {
  const normalizedTitle = title.trim();
  return normalizedTitle ? `${normalizedTitle}${EMPLOYEE_SELECTION_SEPARATOR}${employeeCode}` : employeeCode;
};

const employeeCodeOf = (selection: string): string => {
  const separatorIndex = selection.lastIndexOf(EMPLOYEE_SELECTION_SEPARATOR);
  return separatorIndex < 0 ? selection : selection.slice(separatorIndex + EMPLOYEE_SELECTION_SEPARATOR.length).trim();
};

const datePartsToIso = (year: number, month: number, day: number): string | undefined => {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00.000Z`;
};

const parseDate = (value: CellValue): string | undefined => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return datePartsToIso(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  const text = textOf(value);
  const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return match ? datePartsToIso(Number(match[3]), Number(match[2]), Number(match[1])) : undefined;
};

const identityOf = (draft: IEmployeeCapabilityDraft): string => [
  draft.employeeId,
  draft.domainId,
  draft.specializationId ?? "",
  draft.technologyId ?? "",
  normalizeText(draft.region),
].join("|");

const existingIdentityOf = (snapshot: IEmployeeCapabilitySnapshot): Set<string> => new Set(
  snapshot.capabilities.map((item) => identityOf(item)),
);

const indexBy = <T>(items: readonly T[], keyOf: (item: T) => string): Map<string, readonly T[]> => {
  const result = new Map<string, T[]>();
  items.forEach((item) => {
    const key = keyOf(item);
    if (!key) return;
    const group = result.get(key) || [];
    group.push(item);
    result.set(key, group);
  });
  return result;
};

const findHeader = (worksheet: ExcelJSModule.Worksheet): { headerMap: Map<string, number>; rowNumber: number } | undefined => {
  const lastRowToCheck = Math.min(Math.max(worksheet.rowCount, 1), 5);
  for (let rowNumber = 1; rowNumber <= lastRowToCheck; rowNumber += 1) {
    const columnsByHeader = new Map<string, number>();
    worksheet.getRow(rowNumber).eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      columnsByHeader.set(normalizeText(textOf(cell.value)), columnNumber);
    });
    const headerMap = new Map<string, number>();
    COLUMNS.forEach((column) => {
      const acceptedHeaders = [column.header, ...(LEGACY_COLUMN_HEADERS[column.key] || [])];
      const columnNumber = acceptedHeaders
        .map((header) => columnsByHeader.get(normalizeText(header)))
        .find((candidate) => candidate !== undefined);
      if (columnNumber !== undefined) headerMap.set(column.key, columnNumber);
    });
    if (headerMap.size === COLUMNS.length) return { headerMap, rowNumber };
  }
  return undefined;
};

export class EmployeeCapabilityExcelService {
  public static async buildTemplate(snapshot: IEmployeeCapabilitySnapshot): Promise<IEmployeeCapabilityImportArtifact> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "CTIN TSS";
    workbook.created = new Date();

    const input = workbook.addWorksheet(IMPORT_SHEET);
    input.columns = COLUMNS.map((column) => ({ key: column.key, width: column.width }));
    input.mergeCells("A1:I1");
    input.getCell("A1").value = INPUT_GUIDANCE;
    input.getRow(1).font = { bold: true, color: { argb: "FF166534" } };
    input.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } };
    input.getRow(1).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    input.getRow(1).height = 42;

    COLUMNS.forEach((column, index) => {
      input.getCell(2, index + 1).value = column.header;
    });
    input.views = [{ state: "frozen", ySplit: 2 }];
    input.autoFilter = { from: "A2", to: "I2" };
    input.getRow(2).height = 28;
    input.getRow(2).font = { bold: true, color: { argb: "FFFFFFFF" } };
    input.getRow(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF107C41" } };
    input.getRow(2).alignment = { vertical: "middle", horizontal: "center", wrapText: true };

    const catalog = workbook.addWorksheet(CATALOG_SHEET);
    catalog.columns = [
      { header: "Nhân viên (Họ tên — Mã NV)", key: "employeeSelection", width: 36 },
      { header: "Mã nhân viên", key: "employeeCode", width: 20 },
      { header: "Họ và tên", key: "employeeTitle", width: 30 },
      { header: "Lĩnh vực", key: "domain", width: 24 },
      { header: "Mã chuyên môn", key: "specializationCode", width: 22 },
      { header: "Tên chuyên môn", key: "specializationTitle", width: 30 },
      { header: "Mã công nghệ", key: "technologyCode", width: 22 },
      { header: "Tên công nghệ", key: "technologyTitle", width: 30 },
      { header: "Mức hỗ trợ", key: "level", width: 16 },
      { header: "Khu vực", key: "region", width: 18 },
      { header: "Trạng thái", key: "status", width: 20 },
    ];
    catalog.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    catalog.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0078D4" } };
    catalog.getRow(1).alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    catalog.views = [{ state: "frozen", ySplit: 1 }];
    catalog.autoFilter = { from: "A1", to: "K1" };

    const rowCount = Math.max(
      snapshot.employees.filter((item) => item.isActive && item.employeeCode).length,
      snapshot.domains.filter((item) => item.isActive).length,
      snapshot.specializations.filter((item) => item.isActive).length,
      (snapshot.technologies || []).filter((item) => item.isActive).length,
      EMPLOYEE_CAPABILITY_REGIONS.length,
      EMPLOYEE_CAPABILITY_LEVELS.length,
      2,
    );
    const employees = snapshot.employees
      .filter((item) => item.isActive && item.employeeCode)
      .sort((left, right) => normalizeText(left.title).localeCompare(normalizeText(right.title))
        || normalizeText(left.employeeCode || "").localeCompare(normalizeText(right.employeeCode || "")));
    const domains = snapshot.domains.filter((item) => item.isActive);
    const specializations = snapshot.specializations.filter((item) => item.isActive);
    const technologies = (snapshot.technologies || []).filter((item) => item.isActive);
    for (let index = 0; index < rowCount; index += 1) {
      catalog.addRow({
        employeeSelection: employees[index]
          ? employeeSelectionOf(employees[index].title, employees[index].employeeCode || "")
          : undefined,
        employeeCode: employees[index]?.employeeCode,
        employeeTitle: employees[index]?.title,
        domain: domains[index]?.title,
        specializationCode: specializations[index]?.code,
        specializationTitle: specializations[index]?.title,
        technologyCode: technologies[index]?.code,
        technologyTitle: technologies[index]?.title,
        level: EMPLOYEE_CAPABILITY_LEVELS[index],
        region: EMPLOYEE_CAPABILITY_REGIONS[index],
        status: ["Hoạt động", "Ngừng hoạt động"][index],
      });
    }

    const validationLists: Array<{ name: string; column: string; inputColumn: string; count: number; allowBlank: boolean }> = [
      { name: "DanhSachNhanVien", column: "A", inputColumn: "A", count: employees.length, allowBlank: false },
      { name: "DanhSachLinhVuc", column: "D", inputColumn: "B", count: domains.length, allowBlank: false },
      { name: "DanhSachMaChuyenMon", column: "E", inputColumn: "C", count: specializations.length, allowBlank: true },
      { name: "DanhSachMaCongNghe", column: "G", inputColumn: "D", count: technologies.length, allowBlank: true },
      { name: "DanhSachMucHoTro", column: "I", inputColumn: "E", count: EMPLOYEE_CAPABILITY_LEVELS.length, allowBlank: false },
      { name: "DanhSachKhuVuc", column: "J", inputColumn: "F", count: EMPLOYEE_CAPABILITY_REGIONS.length, allowBlank: false },
      { name: "DanhSachTrangThai", column: "K", inputColumn: "I", count: 2, allowBlank: true },
    ];
    validationLists.forEach((list) => {
      if (list.count > 0) workbook.definedNames.add(`'${CATALOG_SHEET}'!$${list.column}$2:$${list.column}$${list.count + 1}`, list.name);
    });
    if (employees.length > 0) {
      workbook.definedNames.add(`'${CATALOG_SHEET}'!$B$2:$B$${employees.length + 1}`, "DanhSachMaNhanVien");
    }

    for (let row = 3; row <= 2002; row += 1) {
      validationLists.forEach((list) => {
        if (list.count > 0) input.getCell(`${list.inputColumn}${row}`).dataValidation = { type: "list", allowBlank: list.allowBlank, formulae: [list.name] };
      });
      input.getCell(`G${row}`).numFmt = "dd/mm/yyyy";
      input.getCell(`H${row}`).numFmt = "dd/mm/yyyy";
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return {
      fileName: `mau-ma-tran-nang-luc-${new Date().toISOString().slice(0, 10)}.xlsx`,
      mimeType: MIME_TYPE,
      bytes: new Uint8Array(buffer as ArrayBuffer),
    };
  }

  public static async preview(file: File, snapshot: IEmployeeCapabilitySnapshot): Promise<IEmployeeCapabilityImportPreview> {
    if (!file.name.toLocaleLowerCase().endsWith(".xlsx")) throw new Error("Vui lòng chọn file Excel định dạng .xlsx.");
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(await file.arrayBuffer());
    } catch (_error) {
      throw new Error("Không thể đọc file Excel. Vui lòng tải lại file mẫu và thử lại.");
    }
    const worksheet = workbook.getWorksheet(IMPORT_SHEET);
    if (!worksheet) throw new Error(`Không tìm thấy sheet '${IMPORT_SHEET}'.`);

    const header = findHeader(worksheet);
    if (!header) throw new Error(`Thiếu cột bắt buộc: ${COLUMNS.map((column) => column.header).join(", ")}.`);
    const { headerMap, rowNumber: headerRowNumber } = header;

    const employees = indexBy(snapshot.employees, (item) => normalizeText(item.employeeCode || ""));
    const domains = indexBy(snapshot.domains, (item) => normalizeText(item.title));
    const specializations = indexBy(snapshot.specializations, (item) => normalizeText(item.code));
    const technologies = indexBy(snapshot.technologies || [], (item) => normalizeText(item.code));
    const existing = existingIdentityOf(snapshot);
    const seen = new Set<string>();
    const rows: IEmployeeCapabilityImportPreviewRow[] = [];

    for (let rowNumber = headerRowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const value = (key: ColumnKey): CellValue => row.getCell(headerMap.get(key)!).value;
      const values = COLUMNS.map((column) => value(column.key));
      const employeeSelection = textOf(value("employeeCode"));
      if (employeeSelection.startsWith(INSTRUCTION_MARKER)) continue;
      if (values.every((entry) => !textOf(entry) && !(entry instanceof Date))) continue;
      if (rows.length >= MAX_IMPORT_ROWS) throw new Error(`File chỉ được chứa tối đa ${MAX_IMPORT_ROWS} dòng dữ liệu.`);

      const issues: IEmployeeCapabilityImportIssue[] = [];
      if (values.some((entry) => entry && typeof entry === "object" && "formula" in entry)) {
        issues.push({ rowNumber, message: "Không chấp nhận công thức trong dữ liệu nhập." });
      }
      const employeeCode = employeeCodeOf(employeeSelection);
      const domainTitle = textOf(value("domainTitle"));
      const specializationCode = textOf(value("specializationCode"));
      const technologyCode = textOf(value("technologyCode"));
      const levelText = textOf(value("maxSupportLevel")).toLocaleUpperCase();
      const regionText = textOf(value("region"));
      const statusText = textOf(value("status")) || "Hoạt động";
      const effectiveFrom = parseDate(value("effectiveFrom"));
      const effectiveToText = textOf(value("effectiveTo"));
      const effectiveTo = value("effectiveTo") instanceof Date || effectiveToText ? parseDate(value("effectiveTo")) : undefined;

      const employeeMatches = employees.get(normalizeText(employeeCode)) || [];
      const domainMatches = domains.get(normalizeText(domainTitle)) || [];
      const specializationMatches = specializationCode ? specializations.get(normalizeText(specializationCode)) || [] : [];
      const technologyMatches = technologyCode ? technologies.get(normalizeText(technologyCode)) || [] : [];
      if (!employeeCode) issues.push({ rowNumber, message: "Mã nhân viên không được để trống." });
      else if (employeeMatches.length === 0) issues.push({ rowNumber, message: `Không tìm thấy nhân viên có mã '${employeeCode}'.` });
      else if (employeeMatches.length > 1) issues.push({ rowNumber, message: `Mã nhân viên '${employeeCode}' đang bị trùng trong danh mục.` });
      else if (!employeeMatches[0].isActive) issues.push({ rowNumber, message: `Nhân viên '${employeeCode}' đã ngừng hoạt động.` });
      if (!domainTitle) issues.push({ rowNumber, message: "Lĩnh vực không được để trống." });
      else if (domainMatches.length === 0) issues.push({ rowNumber, message: `Không tìm thấy Lĩnh vực '${domainTitle}'.` });
      else if (domainMatches.length > 1) issues.push({ rowNumber, message: `Tên Lĩnh vực '${domainTitle}' đang bị trùng trong danh mục.` });
      else if (!domainMatches[0].isActive) issues.push({ rowNumber, message: `Lĩnh vực '${domainTitle}' đã ngừng hoạt động.` });
      if (specializationCode && specializationMatches.length !== 1) issues.push({ rowNumber, message: `Mã chuyên môn '${specializationCode}' không tồn tại hoặc bị trùng.` });
      else if (specializationMatches[0] && !specializationMatches[0].isActive) issues.push({ rowNumber, message: `Chuyên môn '${specializationCode}' đã ngừng hoạt động.` });
      if (technologyCode && !specializationCode) issues.push({ rowNumber, message: "Cần nhập Mã chuyên môn trước khi nhập Mã công nghệ." });
      else if (technologyCode && technologyMatches.length !== 1) issues.push({ rowNumber, message: `Mã công nghệ '${technologyCode}' không tồn tại hoặc bị trùng.` });
      else if (technologyMatches[0] && !technologyMatches[0].isActive) issues.push({ rowNumber, message: `Công nghệ '${technologyCode}' đã ngừng hoạt động.` });

      const employee = employeeMatches.length === 1 ? employeeMatches[0] : undefined;
      const domain = domainMatches.length === 1 ? domainMatches[0] : undefined;
      const specialization = specializationMatches.length === 1 ? specializationMatches[0] : undefined;
      const technology = technologyMatches.length === 1 ? technologyMatches[0] : undefined;
      if (domain && specialization && specialization.domainId !== domain.id) issues.push({ rowNumber, message: `Chuyên môn '${specializationCode}' không thuộc Lĩnh vực '${domainTitle}'.` });
      if (specialization && technology && technology.specializationId !== specialization.id) issues.push({ rowNumber, message: `Công nghệ '${technologyCode}' không thuộc Chuyên môn '${specializationCode}'.` });
      if (EMPLOYEE_CAPABILITY_LEVELS.indexOf(levelText as EmployeeCapabilityLevel) < 0) issues.push({ rowNumber, message: "Mức hỗ trợ phải là L1, L2 hoặc L3." });
      const region = EMPLOYEE_CAPABILITY_REGIONS.find((item) => normalizeText(item) === normalizeText(regionText));
      if (!region) issues.push({ rowNumber, message: "Khu vực không hợp lệ." });
      if (!effectiveFrom) issues.push({ rowNumber, message: "Ngày bắt đầu phải theo định dạng dd/mm/yyyy và là ngày hợp lệ." });
      if ((value("effectiveTo") instanceof Date || effectiveToText) && !effectiveTo) issues.push({ rowNumber, message: "Ngày kết thúc phải theo định dạng dd/mm/yyyy và là ngày hợp lệ." });
      if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) issues.push({ rowNumber, message: "Ngày kết thúc không được trước ngày bắt đầu." });
      const normalizedStatus = normalizeText(statusText);
      if (normalizedStatus !== normalizeText("Hoạt động") && normalizedStatus !== normalizeText("Ngừng hoạt động")) {
        issues.push({ rowNumber, message: "Trạng thái phải là 'Hoạt động' hoặc 'Ngừng hoạt động'." });
      }

      let draft: IEmployeeCapabilityDraft | undefined;
      if (!issues.length && employee && domain && region && effectiveFrom) {
        draft = {
          employeeId: employee.id,
          domainId: domain.id,
          specializationId: specialization?.id,
          technologyId: technology?.id,
          maxSupportLevel: levelText as EmployeeCapabilityLevel,
          region: region as EmployeeCapabilityRegion,
          effectiveFrom,
          effectiveTo,
          isActive: normalizedStatus !== normalizeText("Ngừng hoạt động"),
        };
      }
      let outcome: IEmployeeCapabilityImportPreviewRow["outcome"] = issues.length ? "invalid" : "new";
      if (draft) {
        const identity = identityOf(draft);
        if (existing.has(identity) || seen.has(identity)) {
          outcome = "duplicate";
          issues.push({ rowNumber, message: existing.has(identity) ? "Năng lực đã tồn tại trong hệ thống và sẽ được bỏ qua." : "Năng lực bị trùng trong file và sẽ được bỏ qua." });
        } else {
          seen.add(identity);
        }
      }
      rows.push({
        rowNumber,
        employeeCode,
        employeeTitle: employee?.title || "",
        domainTitle,
        specializationCode: specializationCode || undefined,
        specializationTitle: specialization?.title,
        technologyCode: technologyCode || undefined,
        technologyTitle: technology?.title,
        maxSupportLevel: (EMPLOYEE_CAPABILITY_LEVELS.indexOf(levelText as EmployeeCapabilityLevel) >= 0 ? levelText : "L1") as EmployeeCapabilityLevel,
        region: (region || "Miền Bắc") as EmployeeCapabilityRegion,
        effectiveFrom: effectiveFrom || "",
        effectiveTo,
        status: normalizedStatus === normalizeText("Ngừng hoạt động") ? "Ngừng hoạt động" : "Hoạt động",
        outcome,
        issues,
        draft,
      });
    }

    return {
      totalRows: rows.length,
      newRows: rows.filter((row) => row.outcome === "new").length,
      duplicateRows: rows.filter((row) => row.outcome === "duplicate").length,
      errorRows: rows.filter((row) => row.outcome === "invalid").length,
      rows,
    };
  }
}
