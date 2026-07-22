import type {
  IImportBatchIdGenerator,
  IImportBatchStore,
  IImportPersistenceGateway,
  IImportReferenceResolver,
} from "../models/ISupportCatalogImportDependencies";
import type {
  IImportBatch,
  IImportConfirmationResult,
  IImportPreview,
  IImportReconciliation,
  IImportValidation,
  ImportBatchStatus,
} from "../models/IImportValidation";
import type {
  IImportSchema,
  ITabularImportSource,
} from "../models/IImportSchema";
import SupportCatalogImportParser from "./SupportCatalogImportParser";
import SupportCatalogImportValidator from "./SupportCatalogImportValidator";

export default class SupportCatalogImportService {
  public constructor(
    private readonly parser: SupportCatalogImportParser,
    private readonly batchStore: IImportBatchStore,
    private readonly persistenceGateway: IImportPersistenceGateway,
    referenceResolver: IImportReferenceResolver,
    private readonly batchIdGenerator: IImportBatchIdGenerator,
  ) {
    this.validator = new SupportCatalogImportValidator(referenceResolver);
  }

  private readonly validator: SupportCatalogImportValidator;

  public async stage(
    source: ITabularImportSource,
    schema: IImportSchema,
    createdAt: Date,
  ): Promise<IImportBatch> {
    const parsed = this.parser.parse(source, schema);
    const validations = await this.validator.validate(parsed, schema);
    const batch: IImportBatch = {
      id: this.batchIdGenerator.next(),
      entityType: parsed.entityType,
      sourceName: parsed.sourceName,
      createdAt,
      status: this.getStagedStatus(validations),
      records: parsed.records,
      validations,
    };
    await this.batchStore.save(batch);
    return batch;
  }

  public async preview(batchId: string): Promise<IImportPreview> {
    const batch = await this.getBatch(batchId);
    const invalidRows = this.getInvalidSourceRows(batch.validations);
    const invalidRecordCount = batch.records.filter(record => invalidRows[record.sourceRow]).length;

    return {
      batchId: batch.id,
      entityType: batch.entityType,
      totalRecordCount: batch.records.length,
      validRecordCount: batch.records.length - invalidRecordCount,
      invalidRecordCount,
      validations: batch.validations,
    };
  }

  public async confirm(batchId: string, confirmedAt: Date): Promise<IImportConfirmationResult> {
    const batch = await this.getBatch(batchId);
    if (batch.status !== "Staged") {
      throw new Error("Only validation-clean staged batches can be confirmed.");
    }
    const persistence = await this.persistenceGateway.persist(batch);
    const confirmedBatch: IImportBatch = {
      ...batch,
      confirmedAt,
      status: this.getConfirmedStatus(persistence.rejectedRecords.length),
    };
    await this.batchStore.update(confirmedBatch);

    return {
      batch: confirmedBatch,
      persistedRecordCount: persistence.persistedBusinessKeys.length,
      rejectedRecordCount: persistence.rejectedRecords.length,
    };
  }

  public reconcile(batchId: string): Promise<IImportReconciliation> {
    return this.persistenceGateway.reconcile(batchId);
  }

  private getStagedStatus(validations: readonly IImportValidation[]): ImportBatchStatus {
    return validations.length === 0 ? "Staged" : "Blocked";
  }

  private getConfirmedStatus(rejectedRecordCount: number): ImportBatchStatus {
    return rejectedRecordCount === 0 ? "Confirmed" : "PartiallyConfirmed";
  }

  private async getBatch(batchId: string): Promise<IImportBatch> {
    const batch = await this.batchStore.getById(batchId);
    if (!batch) throw new Error(`Import batch '${batchId}' was not found.`);
    return batch;
  }

  private getInvalidSourceRows(validations: readonly IImportValidation[]): Record<number, true> {
    return validations.reduce<Record<number, true>>((rows, validation) => {
      if (validation.sourceRow !== undefined) rows[validation.sourceRow] = true;
      return rows;
    }, {});
  }
}
