export interface IImportBatchFailedRow {
  sourceRow: number;
  message: string;
}

export interface IImportBatchConflictRow {
  sourceRow: number;
  entity: string;
  field: string;
  existingValue: string;
  importValue: string;
}

const BOM = String.fromCharCode(0xfeff);

export function buildImportBatchIssuesCsv(
  failedRows: readonly IImportBatchFailedRow[],
  conflicts: readonly IImportBatchConflictRow[],
): string {
  const headers = ["Loại", "Dòng Excel", "Chi tiết"];
  const rows: string[][] = [
    ...failedRows.map(row => ["Lỗi", String(row.sourceRow), row.message]),
    ...conflicts.map(conflict => [
      "Xung đột",
      String(conflict.sourceRow),
      `${conflict.entity} · ${conflict.field} đang là "${conflict.existingValue}", file là "${conflict.importValue}".`,
    ]),
  ];
  const content = [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
  return BOM + content;
}

// Same escaping as ProjectDeviceAuditService.csvCell — guards against CSV-injection formulas
// (a leading =/+/-/@ that a spreadsheet app would otherwise evaluate) and quotes cells containing
// the delimiter, quotes or newlines per RFC 4180.
function csvCell(value: unknown): string {
  let text = value === undefined || value === null ? "" : String(value);
  if (/^[\t\r\n \f\v]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
