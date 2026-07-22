import type {
  IParsedImportRecord,
  SupportCatalogImportEntityType,
} from "./IImportSchema";

export const IMPORT_BATCH_STATUSES = [
  "Staged",
  "Blocked",
  "Confirmed",
  "PartiallyConfirmed",
] as const;
export type ImportBatchStatus = (typeof IMPORT_BATCH_STATUSES)[number];

export const IMPORT_VALIDATION_CODES = [
  "MissingSourceColumn",
  "MissingRequiredValue",
  "MissingBusinessKey",
  "DuplicateBusinessKey",
  "InvalidForeignReference",
] as const;
export type ImportValidationCode = (typeof IMPORT_VALIDATION_CODES)[number];

export interface IImportValidation {
  code: ImportValidationCode;
  sourceRow?: number;
  field?: string;
  value?: string;
}

export interface IImportBatch {
  id: string;
  entityType: SupportCatalogImportEntityType;
  sourceName: string;
  createdAt: Date;
  confirmedAt?: Date;
  status: ImportBatchStatus;
  records: readonly IParsedImportRecord[];
  validations: readonly IImportValidation[];
}

export interface IImportPreview {
  batchId: string;
  entityType: SupportCatalogImportEntityType;
  totalRecordCount: number;
  validRecordCount: number;
  invalidRecordCount: number;
  validations: readonly IImportValidation[];
}

export interface IRejectedImportRecord {
  sourceRow: number;
  businessKey: string;
  reason: string;
}

export interface IImportPersistenceResult {
  persistedBusinessKeys: readonly string[];
  rejectedRecords: readonly IRejectedImportRecord[];
}

export interface IImportConfirmationResult {
  batch: IImportBatch;
  persistedRecordCount: number;
  rejectedRecordCount: number;
}

export interface IImportReconciliation {
  batchId: string;
  expectedRecordCount: number;
  persistedRecordCount: number;
  rejectedRecordCount: number;
  outstandingBusinessKeys: readonly string[];
  isReconciled: boolean;
}
