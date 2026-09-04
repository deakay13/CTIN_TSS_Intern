import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";

import {
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { type IAsset } from "../models/IAsset";
import type {
  IAssetDraft,
  IAssetListPage,
  IAssetListPageRequest,
} from "../models/ISupportCatalogManagement";
import { AssetMapper } from "../helpers/AssetMapper";
import { AssetCommandRepository } from "./AssetCommandRepository";
import AssetSerialRepository from "./AssetSerialRepository";
import { normalizeSupportAssetStatus, SUPPORT_ASSET_SHAREPOINT_VALUES } from "@features/supportCore";

export default class AssetRepository extends ListRepository {
  private static readonly ASSET_METRICS_CACHE_KEY = "asset-metrics";
  private commandRepo: AssetCommandRepository;
  private serialRepo: AssetSerialRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new AssetCommandRepository(this);
    this.serialRepo = new AssetSerialRepository(context);
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) {
      throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  private escapeODataLiteral(value: string): string {
    return value.replace(/'/g, "''");
  }

  private buildPageFilter(request: IAssetListPageRequest): string | undefined {
    const filters: string[] = [];
    if (request.status && request.status !== "all") {
      const status = normalizeSupportAssetStatus(request.status);
      if (!status) throw new Error("Bộ lọc trạng thái thiết bị không hợp lệ.");
      filters.push(`(${SUPPORT_ASSET_SHAREPOINT_VALUES[status]
        .map((value) => `Status eq '${this.escapeODataLiteral(value)}'`).join(" or ")})`);
    }
    if (request.vendorId !== undefined) {
      filters.push(`VendorIdId eq ${request.vendorId}`);
    }
    return filters.length > 0 ? filters.join(" and ") : undefined;
  }

  public async getPage(request: IAssetListPageRequest): Promise<IAssetListPage> {
    const pageSize = Math.min(Math.max(Math.floor(request.pageSize) || 10, 1), 100);
    const result = request.nextLink
      ? await this.getItemsByUrl<any>(request.nextLink)
      : await this.getItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "DeviceCode",
          "DeviceName",
          "SerialNumberNormalized",
          "VendorId/Id",
          "VendorId/VendorName",
          "VendorId/VendorID",
          "VendorId/Title",
          "PartNumber",
          "InstallationLocation",
          "SupportStartAt",
          "SupportEndAt",
          "Status",
        ],
        expand: ["VendorId"],
        filter: this.buildPageFilter(request),
        keyword: request.keyword,
        keywordFields: ["DeviceCode", "SerialNumberNormalized", "DeviceName", "PartNumber"],
        orderBy: [{ field: "DeviceCode", ascending: true }],
        top: pageSize,
      });

    return {
      items: result.items.map((item) => AssetMapper.mapAsset(item)),
      nextLink: result.nextLink,
    };
  }

  public async checkAssetCodeExists(assetCode: string, excludeId?: number): Promise<boolean> {
    if (!assetCode.trim()) return false;
    const result = await this.getItems<any>(this.getConfiguredListTitle(), {
      select: ["Id"],
      filter: `DeviceCode eq '${this.escapeODataLiteral(assetCode.trim())}'`,
      top: 2,
    });
    return result.items.some((item) => Number(item.Id) !== excludeId);
  }

  public async checkSerialExists(serialNumber: string, excludeId?: number): Promise<boolean> {
    return this.serialRepo.checkSerialExists(serialNumber, excludeId);
  }

  public async findDuplicateSerials(serials: string[]): Promise<Set<string>> {
    return this.serialRepo.findDuplicateSerials(serials);
  }

  public async getTotalCount(): Promise<number> {
    const listTitle = this.getConfiguredListTitle().replace(/'/g, "''");
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')?$select=ItemCount`;
    const response = await this.context.spHttpClient.get(
      endpoint,
      SPHttpClient.configurations.v1,
      { headers: { Accept: "application/json;odata=nometadata" } },
    );
    if (!response.ok) {
      throw new Error(`Không thể tải tổng số thiết bị. Mã lỗi ${response.status}.`);
    }

    const payload = await response.json();
    const count = Number(payload?.ItemCount ?? payload?.d?.ItemCount);
    if (!Number.isInteger(count) || count < 0) {
      throw new Error("Tổng số thiết bị không hợp lệ.");
    }
    return count;
  }

  public async getAssetMetrics(): Promise<{ 
    totalCount: number; 
    operatingCount: number;
    replacedCount: number;
    retiredCount: number;
    supportActiveCount: number;
    supportExpiredCount: number;
    supportNotPurchasedCount: number;
  }> {
    const cached = this.cache.get(AssetRepository.ASSET_METRICS_CACHE_KEY);
    if (cached) return cached;

    const listTitle = this.getConfiguredListTitle().replace(/'/g, "''");
    let totalCount = 0;
    try {
      const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')?$select=ItemCount`;
      const response = await this.context.spHttpClient.get(
        endpoint,
        SPHttpClient.configurations.v1,
        { headers: { Accept: "application/json;odata=nometadata" } }
      );
      if (response.ok) {
        const data = await response.json();
        totalCount = data.ItemCount || 0;
      }
    } catch {}

    let operatingCount = 0, replacedCount = 0, retiredCount = 0;
    let supportActiveCount = 0, supportExpiredCount = 0, supportNotPurchasedCount = 0;

    const result = await this.getAllItems<any>(this.getConfiguredListTitle(), {
      select: ["Id", "Status", "SupportEndAt"],
      top: 4999
    });
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    result.forEach((item) => {
      const status = normalizeSupportAssetStatus(item.Status);
      if (!status) throw new Error(`Trạng thái thiết bị #${item.Id} không hợp lệ để thống kê.`);
      if (status === "Operating") operatingCount++;
      else if (status === "Replaced" || status === "Returned") replacedCount++;
      else if (status === "Retired") retiredCount++;

      if (item.SupportEndAt) {
        const endAt = new Date(item.SupportEndAt);
        if (endAt >= today) supportActiveCount++;
        else supportExpiredCount++;
      } else {
        supportNotPurchasedCount++;
      }
    });

    const metrics = {
      totalCount: totalCount || result.length,
      operatingCount,
      replacedCount,
      retiredCount,
      supportActiveCount,
      supportExpiredCount,
      supportNotPurchasedCount,
    };
    this.cache.set(AssetRepository.ASSET_METRICS_CACHE_KEY, metrics);
    return metrics;
  }

  public async getAll(): Promise<IAsset[]> {
    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "DeviceCode",
          "DeviceName",
          "SerialNumberNormalized",
          "VendorId/Id",
          "VendorId/VendorName",
          "VendorId/VendorID",
          "VendorId/Title",
          "PartNumber",
          "InstallationLocation",
          "SupportStartAt",
          "SupportEndAt",
          "Status",
        ],
        expand: ["VendorId"],
        orderBy: [{ field: "DeviceCode", ascending: true }],
      });
    } catch (err) {
      try {
        items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
          orderBy: [{ field: "DeviceCode", ascending: true }],
        });
      } catch (fallbackError) {
        try {
          items = await this.getAllItems<any>(this.getConfiguredListTitle(), {});
        } catch (rawError) {
          console.warn("[AssetRepository] Failed to fetch devices with raw query.", { err, fallbackError, rawError });
          throw rawError;
        }
      }
    }
    return items.map((item) => AssetMapper.mapAsset(item));
  }

  public async getDeviceTypeChoices(): Promise<string[]> {
    return ["Switch", "Router", "Firewall", "Server"];
  }


  public async getStatusChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Status");
      const normalized = Array.from(new Set((choices || [])
        .map(normalizeSupportAssetStatus)
        .filter((status): status is NonNullable<typeof status> => Boolean(status))));
      return normalized.length > 0 ? normalized : ["Operating", "Replaced", "Returned", "Retired"];
    } catch {
      return ["Operating", "Replaced", "Returned", "Retired"];
    }
  }

  public async getById(id: number): Promise<IAsset | undefined> {
    const item = await this.getItemById<any>(this.getConfiguredListTitle(), id);
    return item ? AssetMapper.mapAsset(item) : undefined;
  }

  public async create(draft: IAssetDraft): Promise<IAsset> {
    const created = await this.commandRepo.create(draft);
    this.cache.delete(AssetRepository.ASSET_METRICS_CACHE_KEY);
    return created;
  }

  public async update(id: number, draft: IAssetDraft): Promise<IAsset> {
    const updated = await this.commandRepo.update(id, draft);
    this.cache.delete(AssetRepository.ASSET_METRICS_CACHE_KEY);
    return updated;
  }
}
