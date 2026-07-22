import { SUPPORT_REGIONS } from "@features/supportCore";
import {
  SupportCatalogImportParser,
  SupportCatalogImportService,
  type IImportBatch,
  type IImportBatchIdGenerator,
  type IImportBatchStore,
  type IImportPersistenceGateway,
  type IImportPersistenceResult,
  type IImportPreview,
  type IImportReconciliation,
  type IImportReferenceResolver,
  type IImportSchema,
  type ISupportImportDataSource,
  type ITabularImportSource,
} from "@features/supportImport";

import { getMockSupportProjects } from "./MockSupportData";
import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface IStoredImportBatch extends Omit<IImportBatch, "createdAt" | "confirmedAt"> {
  createdAt: string;
  confirmedAt?: string;
}

interface IMockImportState {
  schemaVersion: 1;
  nextBatchNumber: number;
  batches: IStoredImportBatch[];
  persistedKeysByBatch: Record<string, readonly string[]>;
}

const STORAGE_KEY = "ctin-tss:mock-support-import:v1";
const memoryStorage = new Map<string, string>();

const getDefaultStorage = (): IKeyValueStore => {
  if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
  return {
    get: (key) => window.localStorage.getItem(key) || undefined,
    set: (key, value) => window.localStorage.setItem(key, value),
  };
};

const toStoredBatch = (batch: IImportBatch): IStoredImportBatch => ({
  ...batch,
  createdAt: batch.createdAt.toISOString(),
  confirmedAt: batch.confirmedAt?.toISOString(),
});

const fromStoredBatch = (batch: IStoredImportBatch): IImportBatch => ({
  ...batch,
  createdAt: new Date(batch.createdAt),
  confirmedAt: batch.confirmedAt ? new Date(batch.confirmedAt) : undefined,
});

class MockImportRuntime
  implements IImportBatchStore, IImportPersistenceGateway, IImportReferenceResolver, IImportBatchIdGenerator
{
  private readonly store: MockJsonStore<IMockImportState>;

  public constructor(private readonly now: () => Date, storage: IKeyValueStore) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => ({
      schemaVersion: 1,
      nextBatchNumber: 1,
      batches: [],
      persistedKeysByBatch: {},
    }));
  }

  public next(): string {
    const state = this.readState();
    const batchId = `mock-import-${this.now().getTime()}-${state.nextBatchNumber}`;
    state.nextBatchNumber += 1;
    this.store.write(state);
    return batchId;
  }

  public async save(batch: IImportBatch): Promise<void> {
    const state = this.readState();
    state.batches.push(toStoredBatch(batch));
    this.store.write(state);
  }

  public async getById(batchId: string): Promise<IImportBatch | undefined> {
    const batch = this.readState().batches.find((item) => item.id === batchId);
    return batch ? fromStoredBatch(batch) : undefined;
  }

  public async update(batch: IImportBatch): Promise<void> {
    const state = this.readState();
    const index = state.batches.findIndex((item) => item.id === batch.id);
    if (index < 0) throw new Error(`Import batch '${batch.id}' was not found.`);
    state.batches[index] = toStoredBatch(batch);
    this.store.write(state);
  }

  public async persist(batch: IImportBatch): Promise<IImportPersistenceResult> {
    const state = this.readState();
    const persistedBusinessKeys = batch.records.map((record) => record.businessKey);
    state.persistedKeysByBatch[batch.id] = persistedBusinessKeys;
    this.store.write(state);
    return { persistedBusinessKeys, rejectedRecords: [] };
  }

  public async reconcile(batchId: string): Promise<IImportReconciliation> {
    const batch = await this.getById(batchId);
    if (!batch) throw new Error(`Import batch '${batchId}' was not found.`);
    const persistedBusinessKeys = this.readState().persistedKeysByBatch[batchId] || [];
    const outstandingBusinessKeys = batch.records
      .map((record) => record.businessKey)
      .filter((key) => persistedBusinessKeys.indexOf(key) < 0);
    return {
      batchId,
      expectedRecordCount: batch.records.length,
      persistedRecordCount: persistedBusinessKeys.length,
      rejectedRecordCount: 0,
      outstandingBusinessKeys,
      isReconciled: outstandingBusinessKeys.length === 0,
    };
  }

  public async exists(referenceType: string, value: string): Promise<boolean> {
    if (referenceType === "supportRegion") return SUPPORT_REGIONS.indexOf(value as typeof SUPPORT_REGIONS[number]) >= 0;
    if (referenceType === "supportProject") return getMockSupportProjects().some((project) => project.code === value);
    return false;
  }

  private readState(): IMockImportState {
    const state = this.store.read();
    if (state.schemaVersion !== 1 || !Array.isArray(state.batches) || !Number.isInteger(state.nextBatchNumber)) {
      throw new Error("Mock import storage is invalid.");
    }
    return state;
  }
}

export default class MockSupportImportDataSource implements ISupportImportDataSource {
  private readonly service: SupportCatalogImportService;

  public constructor(
    storage: IKeyValueStore = getDefaultStorage(),
    private readonly now: () => Date = () => new Date(),
  ) {
    const runtime = new MockImportRuntime(now, storage);
    this.service = new SupportCatalogImportService(
      new SupportCatalogImportParser(),
      runtime,
      runtime,
      runtime,
      runtime,
    );
  }

  public async stage(source: ITabularImportSource, schema: IImportSchema): Promise<IImportPreview> {
    const batch = await this.service.stage(source, schema, this.now());
    return this.service.preview(batch.id);
  }

  public confirm(batchId: string) {
    return this.service.confirm(batchId, this.now());
  }

  public reconcile(batchId: string) {
    return this.service.reconcile(batchId);
  }
}
