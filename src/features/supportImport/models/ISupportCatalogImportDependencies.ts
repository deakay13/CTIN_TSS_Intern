import type { IImportBatch, IImportPersistenceResult, IImportReconciliation } from "./IImportValidation";

export interface IImportBatchIdGenerator {
  next(): string;
}

export interface IImportBatchStore {
  save(batch: IImportBatch): Promise<void>;
  getById(batchId: string): Promise<IImportBatch | undefined>;
  update(batch: IImportBatch): Promise<void>;
}

export interface IImportPersistenceGateway {
  persist(batch: IImportBatch): Promise<IImportPersistenceResult>;
  reconcile(batchId: string): Promise<IImportReconciliation>;
}

export interface IImportReferenceResolver {
  exists(referenceType: string, value: string): Promise<boolean>;
}
