import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_RMA_EVENTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import type { IRmaEventRepository } from "../../contracts/IRmaRepositories";
import { RmaDomainError } from "../../domain/RmaErrors";
import type { IRmaEvent, IRmaEventCreateRecord, IRmaPage } from "../../domain/RmaTypes";
import { RMA_EVENT_EXPAND, RMA_EVENT_SELECT } from "./RmaSharePointFields";
import { mapRmaEvent } from "./RmaSharePointMapper";
import { serializeRmaEventCreate, serializeRmaEventStatePatch } from "./RmaSharePointSerializer";

export class SharePointRmaEventRepository extends ListRepository implements IRmaEventRepository {
  public constructor(context: WebPartContext, targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL) {
    super(context, targetSiteUrl);
  }

  public async getByOperationKey(operationKey: string): Promise<IRmaEvent | undefined> {
    const result = await this.getItems<Record<string, unknown>>(this.listTitle(), {
      select: RMA_EVENT_SELECT.slice(),
      expand: RMA_EVENT_EXPAND.slice(),
      filter: `OperationKey eq '${this.escape(operationKey)}'`,
      top: 2,
    });
    if (result.items.length > 1) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Phát hiện nhiều RMA Event dùng cùng khóa thao tác.");
    }
    return result.items[0] ? mapRmaEvent(result.items[0]) : undefined;
  }

  public async begin(input: IRmaEventCreateRecord): Promise<{ event: IRmaEvent; created: boolean }> {
    const existing = await this.getByOperationKey(input.operationKey);
    if (existing) return { event: existing, created: false };
    try {
      const id = await this.addWithoutRetry(serializeRmaEventCreate(input));
      const event = id ? await this.getById(id) : await this.getByOperationKey(input.operationKey);
      if (!event) throw new RmaDomainError("RMA_OPERATION_FAILED", "Đã tạo RMA Event nhưng không thể đọc lại.");
      return { event, created: true };
    } catch (error) {
      if (error instanceof RmaDomainError) throw error;
      const reconciled = await this.getByOperationKey(input.operationKey);
      if (reconciled) return { event: reconciled, created: false };
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể bắt đầu RMA Event.");
    }
  }

  public async markCompleted(id: number, expectedVersion: string): Promise<IRmaEvent> {
    const current = await this.getById(id);
    if (!current) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không tìm thấy RMA Event.", { eventId: id });
    if (current.persistenceState === "Completed") return current;
    return this.updateState(id, expectedVersion, "Completed", current.attemptCount, undefined);
  }

  public async markFailed(id: number, expectedVersion: string, errorCode: string): Promise<IRmaEvent> {
    const current = await this.getById(id);
    if (!current) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không tìm thấy RMA Event.", { eventId: id });
    if (current.persistenceState === "Completed") {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Không được sửa RMA Event đã hoàn tất.", { eventId: id });
    }
    return this.updateState(id, expectedVersion, "Failed", current.attemptCount + 1, errorCode);
  }

  public async listPage(rmaCaseId: number, nextLink?: string, pageSize: number = 50): Promise<IRmaPage<IRmaEvent>> {
    const result = nextLink
      ? await this.getItemsByUrl<Record<string, unknown>>(nextLink)
      : await this.getItems<Record<string, unknown>>(this.listTitle(), {
          select: RMA_EVENT_SELECT.slice(),
          expand: RMA_EVENT_EXPAND.slice(),
          filter: `RmaCaseIdId eq ${rmaCaseId}`,
          orderBy: [{ field: "OccurredAt", ascending: false }, { field: "Id", ascending: false }],
          top: Math.min(Math.max(Math.floor(pageSize), 1), 200),
        });
    const items = result.items.map(mapRmaEvent);
    return { items, nextLink: result.nextLink, visibleCount: items.length };
  }

  private async getById(id: number): Promise<IRmaEvent | undefined> {
    const row = await this.getItemById<Record<string, unknown>>(this.listTitle(), id, {
      select: RMA_EVENT_SELECT.slice(),
      expand: RMA_EVENT_EXPAND.slice(),
    });
    return row ? mapRmaEvent(row) : undefined;
  }

  private async updateState(
    id: number,
    expectedVersion: string,
    state: "Completed" | "Failed",
    attemptCount: number,
    errorCode?: string,
  ): Promise<IRmaEvent> {
    if (!expectedVersion || !expectedVersion.trim()) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Thiếu phiên bản RMA Event.", { eventId: id });
    }
    const entityType = await this.ensureListItemEntityType(this.listTitle());
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(this.listTitle(), id),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": expectedVersion,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({
          __metadata: { type: entityType },
          ...serializeRmaEventStatePatch(state, attemptCount, errorCode),
        }),
      },
      { maxRetries: 0 },
    );
    if (response.status === 412) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "RMA Event đã được cập nhật.", { eventId: id });
    }
    if (!response.ok) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể cập nhật RMA Event.", { eventId: id });
    const updated = await this.getById(id);
    if (!updated) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể đọc lại RMA Event.", { eventId: id });
    return updated;
  }

  private async addWithoutRetry(payload: Record<string, unknown>): Promise<number | undefined> {
    const entityType = await this.ensureListItemEntityType(this.listTitle());
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemsEndpoint(this.listTitle()),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
        },
        body: JSON.stringify({ __metadata: { type: entityType }, ...payload }),
      },
      { maxRetries: 0 },
    );
    const responseText = await response.text();
    if (!response.ok) throw new Error(`RMA Event create failed with status ${response.status}.`);
    if (!responseText.trim()) return undefined;
    const parsed = JSON.parse(responseText);
    const id = Number(parsed?.d?.Id ?? parsed?.Id);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private listTitle(): string {
    if (!ENV_TSS_RMA_EVENTS_LIST_TITLE) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Chưa cấu hình danh sách RMA Event.");
    }
    return ENV_TSS_RMA_EVENTS_LIST_TITLE;
  }

  private escape(value: string): string {
    return value.replace(/'/g, "''");
  }
}
