import type {
  IRmaCase,
  IRmaCaseCreateRecord,
  IRmaCaseListItem,
  IRmaCasePatch,
  IRmaEvent,
  IRmaEventCreateRecord,
  IRmaEvidenceAttachment,
  IRmaListQuery,
  IRmaPage,
} from "../domain/RmaTypes";

export interface IRmaCaseRepository {
  getById(id: number): Promise<IRmaCase | undefined>;
  getByOpenOperationKey(key: string): Promise<IRmaCase | undefined>;
  getActiveByDeviceId(deviceId: number): Promise<IRmaCase | undefined>;
  getActiveByDeviceIds?(deviceIds: readonly number[]): Promise<readonly IRmaCase[]>;
  create(input: IRmaCaseCreateRecord): Promise<IRmaCase>;
  update(id: number, patch: IRmaCasePatch, expectedVersion: string): Promise<IRmaCase>;
  listPage(query: IRmaListQuery): Promise<IRmaPage<IRmaCaseListItem>>;
}

export interface IRmaEventRepository {
  getByOperationKey(operationKey: string): Promise<IRmaEvent | undefined>;
  begin(input: IRmaEventCreateRecord): Promise<{ event: IRmaEvent; created: boolean }>;
  markCompleted(id: number, expectedVersion: string): Promise<IRmaEvent>;
  markFailed(id: number, expectedVersion: string, errorCode: string): Promise<IRmaEvent>;
  listPage(rmaCaseId: number, nextLink?: string, pageSize?: number): Promise<IRmaPage<IRmaEvent>>;
}

export interface IRmaAttachmentRepository {
  list(rmaCaseId: number): Promise<readonly IRmaEvidenceAttachment[]>;
  ensureUpload(input: {
    readonly rmaCaseId: number;
    readonly operationKey: string;
    readonly fileName: string;
    readonly content: Blob | ArrayBuffer;
  }): Promise<IRmaEvidenceAttachment>;
}
