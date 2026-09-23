import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_RMA_CASES_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import type { IRmaCaseRepository } from "../../contracts/IRmaRepositories";
import { buildActiveDeviceKey } from "../../domain/RmaCommands";
import { RmaDomainError } from "../../domain/RmaErrors";
import type {
  IRmaCase,
  IRmaCaseCreateRecord,
  IRmaCaseListItem,
  IRmaCasePatch,
  IRmaListQuery,
  IRmaPage,
} from "../../domain/RmaTypes";
import { RMA_CASE_EXPAND, RMA_CASE_SELECT } from "./RmaSharePointFields";
import { mapRmaCase } from "./RmaSharePointMapper";
import { serializeRmaCaseCreate, serializeRmaCasePatch } from "./RmaSharePointSerializer";
import { rmaPerformanceInfo } from "../../services/rmaDiagnostics";

class SharePointRmaWriteError extends Error {
  public constructor(public readonly status: number, public readonly responseText: string) {
    super(`SharePoint RMA write failed with status ${status}.`);
  }
}

const ACTIVE_DEVICE_QUERY_BATCH_SIZE = 10;

export class SharePointRmaCaseRepository extends ListRepository implements IRmaCaseRepository {
  public constructor(context: WebPartContext, targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL) {
    super(context, targetSiteUrl);
  }

  public async getById(id: number): Promise<IRmaCase | undefined> {
    const row = await this.getItemById<Record<string, unknown>>(this.listTitle(), id, {
      select: RMA_CASE_SELECT.slice(),
      expand: RMA_CASE_EXPAND.slice(),
    });
    return row ? mapRmaCase(row) : undefined;
  }

  public async getByOpenOperationKey(key: string): Promise<IRmaCase | undefined> {
    const rows = await this.getItems<Record<string, unknown>>(this.listTitle(), {
      select: RMA_CASE_SELECT.slice(),
      expand: RMA_CASE_EXPAND.slice(),
      filter: `OpenOperationKey eq '${this.escape(key)}'`,
      top: 2,
    });
    if (rows.items.length > 1) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Phát hiện nhiều hồ sơ dùng cùng khóa thao tác RMA.");
    }
    return rows.items[0] ? mapRmaCase(rows.items[0]) : undefined;
  }

  public async getActiveByDeviceId(deviceId: number): Promise<IRmaCase | undefined> {
    const rows = await this.getItems<Record<string, unknown>>(this.listTitle(), {
      select: RMA_CASE_SELECT.slice(),
      expand: RMA_CASE_EXPAND.slice(),
      filter: `ActiveDeviceKey eq '${buildActiveDeviceKey(deviceId)}'`,
      top: 2,
    });
    if (rows.items.length > 1) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Phát hiện nhiều hồ sơ RMA đang hoạt động cho một thiết bị.");
    }
    return rows.items[0] ? mapRmaCase(rows.items[0]) : undefined;
  }

  public async getActiveByDeviceIds(deviceIds: readonly number[]): Promise<readonly IRmaCase[]> {
    const uniqueIds = Array.from(new Set(deviceIds.filter((id) => Number.isInteger(id) && id > 0)));
    const batchCount = Math.ceil(uniqueIds.length / ACTIVE_DEVICE_QUERY_BATCH_SIZE);
    const correlationId = `active-cases-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const startedAt = Date.now();
    rmaPerformanceInfo("RMA_CREATE_ACTIVE_CASE_BATCHES_STARTED", {
      correlationId,
      deviceCount: uniqueIds.length,
      batchCount,
      batchSize: ACTIVE_DEVICE_QUERY_BATCH_SIZE,
    });
    const activeCases: IRmaCase[] = [];
    for (let offset = 0; offset < uniqueIds.length; offset += ACTIVE_DEVICE_QUERY_BATCH_SIZE) {
      const batch = uniqueIds.slice(offset, offset + ACTIVE_DEVICE_QUERY_BATCH_SIZE);
      const batchStartedAt = Date.now();
      const result = await this.getItems<Record<string, unknown>>(this.listTitle(), {
        select: RMA_CASE_SELECT.slice(),
        expand: RMA_CASE_EXPAND.slice(),
        filter: `(${batch.map((id) => `ActiveDeviceKey eq '${buildActiveDeviceKey(id)}'`).join(" or ")})`,
        top: Math.min(batch.length * 2, 200),
      });
      activeCases.push(...result.items.map(mapRmaCase));
      rmaPerformanceInfo("RMA_CREATE_ACTIVE_CASE_BATCH_COMPLETED", {
        correlationId,
        batchIndex: Math.floor(offset / ACTIVE_DEVICE_QUERY_BATCH_SIZE) + 1,
        batchCount,
        deviceCount: batch.length,
        resultCount: result.items.length,
        durationMs: Date.now() - batchStartedAt,
      });
    }
    const seen = new Set<string>();
    activeCases.forEach((item) => {
      if (!item.activeDeviceKey || seen.has(item.activeDeviceKey)) {
        throw new RmaDomainError("RMA_OPERATION_FAILED", "Phát hiện trùng khóa thiết bị RMA đang hoạt động.");
      }
      seen.add(item.activeDeviceKey);
    });
    rmaPerformanceInfo("RMA_CREATE_ACTIVE_CASE_BATCHES_COMPLETED", {
      correlationId,
      deviceCount: uniqueIds.length,
      batchCount,
      requestCount: batchCount,
      activeCaseCount: activeCases.length,
      durationMs: Date.now() - startedAt,
    });
    return activeCases;
  }

  public async create(input: IRmaCaseCreateRecord): Promise<IRmaCase> {
    const existing = await this.getByOpenOperationKey(input.openOperationKey);
    if (existing) return existing;

    try {
      const createdId = await this.addWithoutRetry(serializeRmaCaseCreate(input));
      const reconciled = createdId ? await this.getById(createdId) : await this.getByOpenOperationKey(input.openOperationKey);
      if (reconciled) return reconciled;
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Đã tạo RMA nhưng không thể đọc lại hồ sơ.");
    } catch (error) {
      if (error instanceof RmaDomainError) throw error;
      const reconciled = await this.getByOpenOperationKey(input.openOperationKey);
      if (reconciled) return reconciled;
      if (this.isUniqueConflict(error) && input.activeDeviceKey) {
        const active = await this.getActiveByDeviceId(input.oldDeviceId);
        throw new RmaDomainError(
          "RMA_ACTIVE_CASE_EXISTS",
          "Thiết bị đã có một hồ sơ RMA đang hoạt động.",
          active ? { existingRmaCaseId: active.id } : undefined,
        );
      }
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể tạo hồ sơ RMA.");
    }
  }

  public async update(id: number, patch: IRmaCasePatch, expectedVersion: string): Promise<IRmaCase> {
    if (!expectedVersion || !expectedVersion.trim()) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Thiếu phiên bản hồ sơ RMA.", { rmaCaseId: id });
    }
    await this.mergeWithEtag(id, serializeRmaCasePatch(patch), expectedVersion);
    const updated = await this.getById(id);
    if (!updated) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể đọc lại hồ sơ RMA sau khi cập nhật.", { rmaCaseId: id });
    }
    return updated;
  }

  public async listPage(query: IRmaListQuery): Promise<IRmaPage<IRmaCaseListItem>> {
    const result = query.nextLink
      ? await this.getItemsByUrl<Record<string, unknown>>(query.nextLink)
      : await this.getItems<Record<string, unknown>>(this.listTitle(), {
          select: RMA_CASE_SELECT.slice(),
          expand: RMA_CASE_EXPAND.slice(),
          filter: this.buildFilter(query),
          top: Math.min(Math.max(Math.floor(query.pageSize || 50), 1), 200),
          orderBy: [{ field: "Modified", ascending: false }],
        });
    const items = result.items.map(mapRmaCase);
    return { items, nextLink: result.nextLink, visibleCount: items.length };
  }

  private listTitle(): string {
    if (!ENV_TSS_RMA_CASES_LIST_TITLE) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Chưa cấu hình danh sách hồ sơ RMA.");
    }
    return ENV_TSS_RMA_CASES_LIST_TITLE;
  }

  private buildFilter(query: IRmaListQuery): string | undefined {
    const filters: string[] = [];
    if (query.ticketId) filters.push(`TicketIdId eq ${query.ticketId}`);
    if (query.projectId) filters.push(`ProjectIdId eq ${query.projectId}`);
    if (query.ownerId) filters.push(`OwnerIdId eq ${query.ownerId}`);
    if (query.oldDeviceId) filters.push(`OldDeviceIdId eq ${query.oldDeviceId}`);
    if (query.deviceId) filters.push(`(OldDeviceIdId eq ${query.deviceId} or NewDeviceIdId eq ${query.deviceId})`);
    if (query.statuses?.length) {
      filters.push(`(${query.statuses.map((status) => `Status eq '${this.escape(status)}'`).join(" or ")})`);
    }
    if (query.outcomes?.length) {
      filters.push(`(${query.outcomes.map((outcome) => `OutcomeType eq '${this.escape(outcome)}'`).join(" or ")})`);
    }
    const keyword = query.keyword?.trim();
    if (keyword) {
      const value = this.escape(keyword);
      filters.push(`(${["Title", "VendorSrNumber", "VendorRmaNumber", "OldSerialSnapshot", "NewSerialCandidate"]
        .map((field) => `substringof('${value}',${field})`).join(" or ")})`);
    }
    return filters.length ? filters.join(" and ") : undefined;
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
    if (!response.ok) throw new SharePointRmaWriteError(response.status, responseText);
    if (!responseText.trim()) return undefined;
    const parsed = JSON.parse(responseText);
    const id = Number(parsed?.d?.Id ?? parsed?.Id);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private async mergeWithEtag(id: number, payload: Record<string, unknown>, expectedVersion: string): Promise<void> {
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
        body: JSON.stringify({ __metadata: { type: entityType }, ...payload }),
      },
      { maxRetries: 0 },
    );
    if (response.status === 412) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Hồ sơ RMA đã được người khác cập nhật.", { rmaCaseId: id });
    }
    if (!response.ok) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể cập nhật hồ sơ RMA.", { rmaCaseId: id });
    }
  }

  private isUniqueConflict(error: unknown): boolean {
    if (!(error instanceof SharePointRmaWriteError)) return false;
    const body = error.responseText.toLowerCase();
    return error.status === 409 || body.indexOf("duplicate") >= 0 || body.indexOf("unique") >= 0;
  }

  private escape(value: string): string {
    return value.replace(/'/g, "''");
  }
}
