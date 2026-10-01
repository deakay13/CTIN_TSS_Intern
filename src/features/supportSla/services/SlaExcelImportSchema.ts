import type * as ExcelJSModule from "exceljs";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

export type SlaExcelImportMode = "definitions" | "warnings";

export interface ISlaExcelImportField {
  key: string;
  label: string;
  required: boolean;
  aliases: readonly string[];
}

export type SlaExcelColumnMapping = Record<string, number | undefined>;

export interface ISlaExcelColumn {
  columnNumber: number;
  label: string;
}

export interface ISlaExcelInspection {
  sheetName: string;
  sheetNames: readonly string[];
  columns: readonly ISlaExcelColumn[];
  fields: readonly ISlaExcelImportField[];
  suggestedMapping: SlaExcelColumnMapping;
  missingFields: readonly ISlaExcelImportField[];
  isCompatible: boolean;
}

const DEFINITION_FIELDS: readonly ISlaExcelImportField[] = [
  { key: "mãsla", label: "Mã SLA", required: true, aliases: ["SLA Code", "Ma SLA"] },
  { key: "description", label: "Mô tả", required: false, aliases: ["Description"] },
  { key: "projectcode", label: "Project Code", required: true, aliases: ["Mã dự án", "Project"] },
  { key: "priority", label: "Priority/Severity", required: true, aliases: ["Severity", "Mức độ", "Độ ưu tiên"] },
  { key: "baogồmthứbảy,chủnhật", label: "Bao gồm thứ bảy, chủ nhật", required: false, aliases: ["24/7", "Weekend"] },
  { key: "thờigianphảnhồiphút", label: "Thời gian phản hồi (phút)", required: true, aliases: ["Response Minutes"] },
  { key: "thờigianonsitetiếng", label: "Thời gian onsite (tiếng)", required: false, aliases: ["Onsite Hours"] },
  { key: "thờigianxửlýtạmthờitiếng", label: "Thời gian xử lý tạm thời (tiếng)", required: false, aliases: ["Workaround Hours"] },
  { key: "thờigianxửlýtriệtđểday", label: "Thời gian xử lý triệt để (day)", required: false, aliases: ["Resolution Days"] },
];

const WARNING_FIELDS: readonly ISlaExcelImportField[] = [
  { key: "mãsla", label: "Mã SLA", required: true, aliases: ["SLA Code", "Ma SLA"] },
  { key: "mứccảnhbáosla-respondphút", label: "Cảnh báo Response", required: false, aliases: ["Response Warning", "Warn Response"] },
  { key: "mứccảnhbáosla-l1day", label: "Cảnh báo L1", required: false, aliases: ["L1 Warning", "Escalate L1"] },
  { key: "mứccảnhbáosla-l2day", label: "Cảnh báo L2", required: false, aliases: ["L2 Warning", "Escalate L2"] },
  { key: "mứccảnhbáosla-l3day", label: "Cảnh báo L3", required: false, aliases: ["L3 Warning", "Escalate L3"] },
  { key: "mứccảnhbáosla-leaderday", label: "Cảnh báo Leader", required: false, aliases: ["Leadership Warning", "Leader Warning", "Escalate Leader"] },
];

export const getSlaExcelImportFields = (mode: SlaExcelImportMode): readonly ISlaExcelImportField[] =>
  mode === "definitions" ? DEFINITION_FIELDS : WARNING_FIELDS;

export const normalizeSlaExcelHeader = (value: unknown): string => {
  const text = value === undefined || value === null ? "" : String(value);
  const normalized = typeof text.normalize === "function" ? text.normalize("NFD") : text;
  return normalized
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u00a0\u200B\uFEFF]/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
};

const matchesField = (header: string, field: ISlaExcelImportField): boolean => {
  const normalizedHeader = normalizeSlaExcelHeader(header);
  return [field.label, field.key, ...field.aliases]
    .some((candidate) => normalizeSlaExcelHeader(candidate) === normalizedHeader);
};

export const inspectSlaExcelFile = async (
  file: File,
  mode: SlaExcelImportMode,
): Promise<ISlaExcelInspection> => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const worksheets = workbook.worksheets.filter((item) => item.rowCount > 0);
  if (!worksheets.length) throw new Error("File Excel không có sheet dữ liệu.");

  const fields = getSlaExcelImportFields(mode);
  const worksheet = [...worksheets].sort((left, right) => {
    const matchedFieldCount = (item: ExcelJSModule.Worksheet): number => {
      const headers = resolveSlaExcelHeaders(item);
      return fields.filter((field) => headers.has(field.key)).length;
    };
    return matchedFieldCount(right) - matchedFieldCount(left);
  })[0];

  const columns: ISlaExcelColumn[] = [];
  worksheet.getRow(1).eachCell({ includeEmpty: true }, (cell, columnNumber) => {
    const label = cell.text || String(cell.value || "");
    if (label.trim()) columns.push({ columnNumber, label: label.trim() });
  });

  const suggestedMapping: SlaExcelColumnMapping = {};
  fields.forEach((field) => {
    suggestedMapping[field.key] = columns.find((column) => matchesField(column.label, field))?.columnNumber;
  });
  const missingFields = fields.filter((field) => !suggestedMapping[field.key]);
  return {
    sheetName: worksheet.name,
    sheetNames: worksheets.map((item) => item.name),
    columns,
    fields,
    suggestedMapping,
    missingFields,
    isCompatible: missingFields.length === 0,
  };
};

export const resolveSlaExcelHeaders = (
  worksheet: ExcelJSModule.Worksheet,
  mapping?: SlaExcelColumnMapping,
): Map<string, number> => {
  if (mapping) {
    return new Map(Object.keys(mapping)
      .filter((key) => Boolean(mapping[key]))
      .map((key) => [key, mapping[key] as number]));
  }
  const headers = new Map<string, number>();
  worksheet.getRow(1).eachCell({ includeEmpty: true }, (cell, columnNumber) => {
    const normalized = normalizeSlaExcelHeader(cell.text || cell.value);
    [...DEFINITION_FIELDS, ...WARNING_FIELDS].forEach((field) => {
      if (!headers.has(field.key) && matchesField(normalized, field)) headers.set(field.key, columnNumber);
    });
  });
  return headers;
};
