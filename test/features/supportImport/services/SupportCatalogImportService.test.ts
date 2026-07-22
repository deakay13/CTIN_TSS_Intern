import {
  SupportCatalogImportParser,
  SupportCatalogImportService,
  type IImportBatch,
  type IImportBatchIdGenerator,
  type IImportBatchStore,
  type IImportPersistenceResult,
  type IImportPersistenceGateway,
  type IImportReconciliation,
  type IImportReferenceResolver,
  type IImportSchema,
  type ITabularImportSource,
} from "@features/supportImport";

const schema: IImportSchema = {
  entityType: "SupportProject",
  columns: [
    { sourceColumn: "Contract code", targetField: "code", required: true },
    { sourceColumn: "Customer", targetField: "customerName", required: true },
    { sourceColumn: "Region", targetField: "region", required: true },
  ],
  businessKeyFields: ["code"],
  foreignReferences: [
    { field: "region", referenceType: "supportRegion", required: true },
  ],
};

const source: ITabularImportSource = {
  sourceName: "support-contracts.xlsx",
  columns: ["Contract code", "Customer", "Region"],
  rows: [
    ["CT-001", "Customer A", "North"],
    ["CT-001", "Customer B", "North"],
    ["CT-003", "Customer C", "Unknown"],
  ],
};

class InMemoryBatchStore implements IImportBatchStore {
  private readonly batches = new Map<string, IImportBatch>();

  public async save(batch: IImportBatch): Promise<void> {
    this.batches.set(batch.id, batch);
  }

  public async getById(batchId: string): Promise<IImportBatch | undefined> {
    return this.batches.get(batchId);
  }

  public async update(batch: IImportBatch): Promise<void> {
    this.batches.set(batch.id, batch);
  }
}

class FixedBatchIdGenerator implements IImportBatchIdGenerator {
  public next(): string {
    return "batch-20260722-001";
  }
}

class RegionReferenceResolver implements IImportReferenceResolver {
  public async exists(referenceType: string, value: string): Promise<boolean> {
    return referenceType === "supportRegion" && value === "North";
  }
}

class RecordingPersistenceGateway implements IImportPersistenceGateway {
  public persistedBatchIds: string[] = [];

  public async persist(batch: IImportBatch): Promise<IImportPersistenceResult> {
    this.persistedBatchIds.push(batch.id);
    return {
      persistedBusinessKeys: batch.records.map(record => record.businessKey),
      rejectedRecords: [],
    };
  }

  public async reconcile(batchId: string): Promise<IImportReconciliation> {
    return {
      batchId,
      expectedRecordCount: 0,
      persistedRecordCount: 0,
      rejectedRecordCount: 0,
      outstandingBusinessKeys: [],
      isReconciled: true,
    };
  }
}

const createService = (gateway = new RecordingPersistenceGateway()): SupportCatalogImportService =>
  new SupportCatalogImportService(
    new SupportCatalogImportParser(),
    new InMemoryBatchStore(),
    gateway,
    new RegionReferenceResolver(),
    new FixedBatchIdGenerator(),
  );

describe("SupportCatalogImportService", () => {
  it("stages a preview with duplicate business-key and invalid foreign-reference errors", async () => {
    const batch = await createService().stage(source, schema, new Date("2026-07-22T08:00:00.000Z"));

    expect(batch.id).toBe("batch-20260722-001");
    expect(batch.status).toBe("Blocked");
    expect(batch.records).toHaveLength(3);
    expect(batch.validations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "DuplicateBusinessKey", sourceRow: 2 }),
        expect.objectContaining({ code: "DuplicateBusinessKey", sourceRow: 3 }),
        expect.objectContaining({ code: "InvalidForeignReference", sourceRow: 4, field: "region" }),
      ]),
    );
  });

  it("confirms only a validation-clean staged batch and returns a persisted result", async () => {
    const gateway = new RecordingPersistenceGateway();
    const service = createService(gateway);
    const cleanSource: ITabularImportSource = {
      ...source,
      rows: [["CT-001", "Customer A", "North"]],
    };
    const staged = await service.stage(cleanSource, schema, new Date("2026-07-22T08:00:00.000Z"));

    const result = await service.confirm(staged.id, new Date("2026-07-22T09:00:00.000Z"));

    expect(result.batch.status).toBe("Confirmed");
    expect(result.persistedRecordCount).toBe(1);
    expect(gateway.persistedBatchIds).toEqual([staged.id]);
  });

  it("returns reconciliation supplied by the persistence gateway", async () => {
    const service = createService();

    const reconciliation = await service.reconcile("batch-20260722-001");

    expect(reconciliation).toMatchObject({
      batchId: "batch-20260722-001",
      isReconciled: true,
    });
  });
});
