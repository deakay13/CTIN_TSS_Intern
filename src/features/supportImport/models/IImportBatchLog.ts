export const IMPORT_BATCH_LOG_STATUSES = ["Completed", "PartiallyFailed", "Failed"] as const;
export type ImportBatchLogStatus = (typeof IMPORT_BATCH_LOG_STATUSES)[number];

export interface IImportBatchLogEntry {
  fileName: string;
  importedAt: Date;
  importedByEmail: string;
  importedByName?: string;
  totalRows: number;
  newRows: number;
  skippedRows: number;
  failedRows: number;
  conflictRows: number;
  status: ImportBatchLogStatus;
  errorSummary?: string;
}
