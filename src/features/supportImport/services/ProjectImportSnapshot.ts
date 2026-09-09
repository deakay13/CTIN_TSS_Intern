import type { IProjectDataImportResult } from "./ProjectDataImportService";
import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectImportSaveInput, IProjectImportSnapshot } from "../models/IProjectImportHistory";

export const PROJECT_IMPORT_SNAPSHOT_FILE_NAME = "du-lieu-nhap-v1.json";
export const PROJECT_IMPORT_SNAPSHOT_MAX_BYTES = 10 * 1024 * 1024;

const RECORD_FIELDS: ReadonlyArray<keyof Omit<IParsedProjectRecord, "sourceRow">> = [
  "projectCode", "projectName", "po", "deviceName", "partNumber", "serialNumber", "customer",
  "startDate", "endDate", "supplier", "startDateSup", "endDateSup", "customerWarning",
  "vendorWarning", "snWarranty", "updatedDate",
];

export function createProjectImportSnapshot(input: IProjectImportSaveInput, capturedAt: Date): IProjectImportSnapshot {
  return {
    version: 1,
    fileName: input.fileName,
    capturedAt: capturedAt.toISOString(),
    records: input.records.map(record => ({ ...record })),
    ...(input.heldRows !== undefined ? { heldRows: input.heldRows.map(row => ({ ...row })) } : {}),
    ...(input.result ? { result: input.result } : {}),
    ...(input.errorMessage !== undefined ? { errorMessage: input.errorMessage } : {}),
  };
}

export function serializeProjectImportSnapshot(snapshot: IProjectImportSnapshot): string {
  const content = JSON.stringify(snapshot);
  if (byteLength(content) > PROJECT_IMPORT_SNAPSHOT_MAX_BYTES) throw new Error(`Dữ liệu chi tiết lịch sử vượt giới hạn ${PROJECT_IMPORT_SNAPSHOT_MAX_BYTES / (1024 * 1024)} MB. Giới hạn này áp dụng cho lịch sử, không phải tập tin Excel.`);
  return content;
}

export function parseProjectImportSnapshot(content: string): IProjectImportSnapshot {
  if (byteLength(content) > PROJECT_IMPORT_SNAPSHOT_MAX_BYTES) throw new Error(`Dữ liệu chi tiết lịch sử vượt giới hạn ${PROJECT_IMPORT_SNAPSHOT_MAX_BYTES / (1024 * 1024)} MB. Giới hạn này áp dụng cho lịch sử, không phải tập tin Excel.`);
  let value: unknown;
  try { value = JSON.parse(content); } catch (_) { throw new Error("Dữ liệu lịch sử import không phải JSON hợp lệ."); }
  if (!isObject(value) || value.version !== 1 || typeof value.fileName !== "string" || !isIsoDate(value.capturedAt)
    || !Array.isArray(value.records) || !value.records.every(isRecord)
    || (value.heldRows !== undefined && !isHeldRows(value.heldRows, value.records))
    || (value.result !== undefined && !isResult(value.result))
    || (value.errorMessage !== undefined && typeof value.errorMessage !== "string")) {
    throw new Error("Dữ liệu lịch sử import không đúng cấu trúc phiên bản 1.");
  }
  return value as unknown as IProjectImportSnapshot;
}

function isRecord(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (value.sourceRow !== undefined && (!Number.isInteger(value.sourceRow) || (value.sourceRow as number) <= 0)) return false;
  return RECORD_FIELDS.every(field => typeof value[field] === "string");
}

function isHeldRows(value: unknown, records: unknown[]): boolean {
  if (!Array.isArray(value)) return false;
  const sourceRows = new Set(records.map(record => (record as IParsedProjectRecord).sourceRow));
  const seen = new Set<number>();
  return value.every(row => {
    if (!isObject(row) || !isPositiveInteger(row.sourceRow) || typeof row.message !== "string"
      || !row.message.trim() || !sourceRows.has(row.sourceRow as number) || seen.has(row.sourceRow as number)) return false;
    seen.add(row.sourceRow as number);
    return true;
  });
}

function isResult(value: unknown): value is IProjectDataImportResult {
  if (!isObject(value) || !isNonNegativeInteger(value.importedRows) || !isNonNegativeInteger(value.skippedRows)
    || !Array.isArray(value.failedRows) || !Array.isArray(value.conflicts)) return false;
  return value.failedRows.every(row => isObject(row) && isPositiveInteger(row.sourceRow) && typeof row.message === "string")
    && value.conflicts.every(conflict => isObject(conflict) && isPositiveInteger(conflict.sourceRow)
      && typeof conflict.entity === "string" && typeof conflict.field === "string"
      && typeof conflict.existingValue === "string" && typeof conflict.importValue === "string");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function isNonNegativeInteger(value: unknown): boolean { return Number.isInteger(value) && (value as number) >= 0; }
function isPositiveInteger(value: unknown): boolean { return Number.isInteger(value) && (value as number) > 0; }
function isIsoDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return !isNaN(date.getTime()) && date.toISOString() === value;
}
function byteLength(value: string): number { return new Blob([value]).size; }
