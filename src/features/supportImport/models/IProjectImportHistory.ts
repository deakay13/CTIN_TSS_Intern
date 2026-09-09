import type { IParsedProjectRecord } from "../services/ProjectDataParser";
import type { IProjectDataImportResult } from "../services/ProjectDataImportService";
import type { ImportBatchLogStatus } from "./IImportBatchLog";
import type { IProjectImportHeldRow } from "./IProjectImportComparison";

export interface IProjectImportSnapshot {
  version: 1;
  fileName: string;
  capturedAt: string;
  records: IParsedProjectRecord[];
  heldRows?: readonly IProjectImportHeldRow[];
  result?: IProjectDataImportResult;
  errorMessage?: string;
}
export interface IProjectImportHistoryEntry {
  id: number;
  code: string;
  fileName: string;
  importedAt: string;
  importedByName: string;
  importedByEmail: string;
  totalRows: number;
  newRows: number;
  skippedRows: number;
  failedRows: number;
  conflictRows: number;
  status: ImportBatchLogStatus;
  hasSnapshot: boolean;
}
export interface IProjectImportHistoryPage {
  items: IProjectImportHistoryEntry[];
  nextLink?: string;
}
export interface IProjectImportSaveInput {
  fileName: string;
  records: readonly IParsedProjectRecord[];
  heldRows?: readonly IProjectImportHeldRow[];
  currentUser?: { email: string; displayName?: string };
  result?: IProjectDataImportResult;
  errorMessage?: string;
}
export interface IProjectImportHistoryService {
  list(nextLink?: string): Promise<IProjectImportHistoryPage>;
  read(id: number): Promise<IProjectImportSnapshot | null>;
  save(input: IProjectImportSaveInput): Promise<void>;
}
