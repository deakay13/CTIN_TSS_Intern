import type {
  IRmaAttachmentRepository,
  IRmaCaseRepository,
  IRmaEventRepository,
} from "../../contracts/IRmaRepositories";
import { RmaDomainError } from "../../domain/RmaErrors";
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
} from "../../domain/RmaTypes";

const version = (value: number): string => `W/"${value}"`;

export class InMemoryRmaCaseRepository implements IRmaCaseRepository {
  private readonly items: IRmaCase[];
  private versionSequence = 0;
  private idSequence = 0;

  public constructor(seed: readonly IRmaCase[] = []) {
    this.items = seed.map((item) => ({ ...item }));
    this.idSequence = this.items.reduce((max, item) => Math.max(max, item.id), 0);
    this.versionSequence = this.items.length;
  }

  public async getById(id: number): Promise<IRmaCase | undefined> {
    return this.clone(this.items.find((item) => item.id === id));
  }

  public async getByOpenOperationKey(key: string): Promise<IRmaCase | undefined> {
    return this.clone(this.items.find((item) => item.openOperationKey === key));
  }

  public async getActiveByDeviceId(deviceId: number): Promise<IRmaCase | undefined> {
    return this.clone(this.items.find((item) => item.activeDeviceKey === `DEVICE:${deviceId}`));
  }

  public async getActiveByDeviceIds(deviceIds: readonly number[]): Promise<readonly IRmaCase[]> {
    const keys = new Set(deviceIds.map((id) => `DEVICE:${id}`));
    return this.items.filter((item) => item.activeDeviceKey && keys.has(item.activeDeviceKey))
      .map((item) => this.clone(item) as IRmaCase);
  }

  public async create(input: IRmaCaseCreateRecord): Promise<IRmaCase> {
    const existing = this.items.find((item) => item.openOperationKey === input.openOperationKey);
    if (existing) return this.clone(existing) as IRmaCase;
    const active = input.activeDeviceKey
      ? this.items.find((item) => item.activeDeviceKey === input.activeDeviceKey)
      : undefined;
    if (active) {
      throw new RmaDomainError(
        "RMA_ACTIVE_CASE_EXISTS",
        "Thiết bị đã có hồ sơ RMA đang hoạt động.",
        { existingRmaCaseId: active.id },
      );
    }
    const created: IRmaCase = {
      ...input,
      id: ++this.idSequence,
      version: this.nextVersion(),
      modifiedAt: new Date(this.idSequence * 1000).toISOString(),
    };
    this.items.push(created);
    return this.clone(created) as IRmaCase;
  }

  public async update(id: number, patch: IRmaCasePatch, expectedVersion: string): Promise<IRmaCase> {
    const index = this.items.findIndex((item) => item.id === id);
    if (index < 0) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không tìm thấy hồ sơ RMA.", { rmaCaseId: id });
    const current = this.items[index];
    if (current.version !== expectedVersion) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Hồ sơ RMA đã được cập nhật.", { rmaCaseId: id });
    }
    if (patch.activeDeviceKey) {
      const duplicate = this.items.find((item) => item.id !== id && item.activeDeviceKey === patch.activeDeviceKey);
      if (duplicate) {
        throw new RmaDomainError(
          "RMA_ACTIVE_CASE_EXISTS",
          "Thiết bị đã có hồ sơ RMA đang hoạt động.",
          { existingRmaCaseId: duplicate.id },
        );
      }
    }
    const updated: IRmaCase = {
      ...current,
      ...patch,
      version: this.nextVersion(),
      modifiedAt: new Date((this.versionSequence + 1) * 1000).toISOString(),
    };
    this.items[index] = updated;
    return this.clone(updated) as IRmaCase;
  }

  public async listPage(query: IRmaListQuery): Promise<IRmaPage<IRmaCaseListItem>> {
    let matches = this.items.slice();
    if (query.ticketId) matches = matches.filter((item) => item.ticketId === query.ticketId);
    if (query.projectId) matches = matches.filter((item) => item.projectId === query.projectId);
    if (query.ownerId) matches = matches.filter((item) => item.ownerId === query.ownerId);
    if (query.oldDeviceId) matches = matches.filter((item) => item.oldDeviceId === query.oldDeviceId);
    if (query.deviceId) matches = matches.filter((item) => item.oldDeviceId === query.deviceId || item.newDeviceId === query.deviceId);
    if (query.statuses?.length) matches = matches.filter((item) => query.statuses?.indexOf(item.status) !== -1);
    if (query.outcomes?.length) matches = matches.filter((item) => query.outcomes?.indexOf(item.outcomeType) !== -1);
    if (query.keyword?.trim()) {
      const needle = query.keyword.trim().toLowerCase();
      matches = matches.filter((item) => [
        item.code, item.vendorSrNumber, item.vendorRmaNumber, item.oldSerialSnapshot, item.newSerialCandidate,
      ].some((value) => value?.toLowerCase().indexOf(needle) !== -1));
    }
    const offset = Number(query.nextLink || 0) || 0;
    const size = Math.min(Math.max(Math.floor(query.pageSize || 50), 1), 200);
    const page = matches.slice(offset, offset + size).map((item) => this.clone(item) as IRmaCase);
    return {
      items: page,
      nextLink: offset + size < matches.length ? String(offset + size) : undefined,
      visibleCount: page.length,
    };
  }

  private nextVersion(): string {
    this.versionSequence += 1;
    return version(this.versionSequence);
  }

  private clone(item?: IRmaCase): IRmaCase | undefined {
    return item ? { ...item } : undefined;
  }
}

export class InMemoryRmaEventRepository implements IRmaEventRepository {
  private readonly items: IRmaEvent[];
  private versionSequence = 0;
  private idSequence = 0;

  public constructor(seed: readonly IRmaEvent[] = []) {
    this.items = seed.map((item) => ({ ...item }));
    this.idSequence = this.items.reduce((max, item) => Math.max(max, item.id), 0);
    this.versionSequence = this.items.length;
  }

  public async getByOperationKey(operationKey: string): Promise<IRmaEvent | undefined> {
    const item = this.items.find((candidate) => candidate.operationKey === operationKey);
    return item ? { ...item } : undefined;
  }

  public async begin(input: IRmaEventCreateRecord): Promise<{ event: IRmaEvent; created: boolean }> {
    const existing = this.items.find((item) => item.operationKey === input.operationKey);
    if (existing) return { event: { ...existing }, created: false };
    const event: IRmaEvent = {
      ...input,
      id: ++this.idSequence,
      version: this.nextVersion(),
    };
    this.items.push(event);
    return { event: { ...event }, created: true };
  }

  public async markCompleted(id: number, expectedVersion: string): Promise<IRmaEvent> {
    const current = this.required(id);
    if (current.persistenceState === "Completed") return { ...current };
    return this.updateState(current, expectedVersion, "Completed", current.attemptCount, undefined);
  }

  public async markFailed(id: number, expectedVersion: string, errorCode: string): Promise<IRmaEvent> {
    const current = this.required(id);
    if (current.persistenceState === "Completed") {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Không được sửa RMA Event đã hoàn tất.", { eventId: id });
    }
    return this.updateState(current, expectedVersion, "Failed", current.attemptCount + 1, errorCode);
  }

  public async listPage(rmaCaseId: number, nextLink?: string, pageSize: number = 50): Promise<IRmaPage<IRmaEvent>> {
    const matches = this.items.filter((item) => item.rmaCaseId === rmaCaseId);
    const offset = Number(nextLink || 0) || 0;
    const size = Math.min(Math.max(Math.floor(pageSize), 1), 200);
    const page = matches.slice(offset, offset + size).map((item) => ({ ...item }));
    return {
      items: page,
      nextLink: offset + size < matches.length ? String(offset + size) : undefined,
      visibleCount: page.length,
    };
  }

  private updateState(
    current: IRmaEvent,
    expectedVersion: string,
    persistenceState: "Completed" | "Failed",
    attemptCount: number,
    lastErrorCode?: string,
  ): IRmaEvent {
    if (current.version !== expectedVersion) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "RMA Event đã được cập nhật.", { eventId: current.id });
    }
    const updated: IRmaEvent = {
      ...current,
      persistenceState,
      attemptCount,
      lastErrorCode,
      version: this.nextVersion(),
    };
    this.items[this.items.findIndex((item) => item.id === current.id)] = updated;
    return { ...updated };
  }

  private required(id: number): IRmaEvent {
    const event = this.items.find((item) => item.id === id);
    if (!event) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không tìm thấy RMA Event.", { eventId: id });
    return event;
  }

  private nextVersion(): string {
    this.versionSequence += 1;
    return version(this.versionSequence);
  }
}

export class InMemoryRmaAttachmentRepository implements IRmaAttachmentRepository {
  private readonly items = new Map<number, IRmaEvidenceAttachment[]>();

  public async list(rmaCaseId: number): Promise<readonly IRmaEvidenceAttachment[]> {
    return (this.items.get(rmaCaseId) || []).map((item) => ({ ...item }));
  }

  public async ensureUpload(input: {
    readonly rmaCaseId: number;
    readonly operationKey: string;
    readonly fileName: string;
    readonly content: Blob | ArrayBuffer;
  }): Promise<IRmaEvidenceAttachment> {
    const fragment = input.operationKey.replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 8).padEnd(8, "0");
    const name = `${fragment}_${input.fileName.replace(/[^a-zA-Z0-9._ -]/g, "-")}`;
    const current = this.items.get(input.rmaCaseId) || [];
    const existing = current.find((item) => item.name === name);
    if (existing) return { ...existing };
    const size = input.content instanceof ArrayBuffer ? input.content.byteLength : input.content.size;
    const attachment: IRmaEvidenceAttachment = {
      name,
      url: `https://mock.local/rma/${input.rmaCaseId}/${encodeURIComponent(name)}`,
      size,
      uniqueId: `${input.rmaCaseId}:${name}`,
    };
    current.push(attachment);
    this.items.set(input.rmaCaseId, current);
    return { ...attachment };
  }
}
