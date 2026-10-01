import { readDeviceSupportPeriods, latestDeviceSupportPeriod } from "@features/supportCore/helpers/deviceSupportPeriods";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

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
  private static readonly SEARCH_FIELDS = [
    "DeviceCode",
    "SerialNumberNormalized",
    "DeviceName",
    "PartNumber",
    "InstallationLocation",
  ] as const;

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
      const statusValues = status === "Retired"
        ? [...SUPPORT_ASSET_SHAREPOINT_VALUES.Retired, ...SUPPORT_ASSET_SHAREPOINT_VALUES.Replaced]
        : SUPPORT_ASSET_SHAREPOINT_VALUES[status];
      filters.push(`(${statusValues
        .map((value) => `Status eq '${this.escapeODataLiteral(value)}'`).join(" or ")})`);
    }
    if (request.vendorId !== undefined) {
      filters.push(`VendorIdId eq ${request.vendorId}`);
    }
    return filters.length > 0 ? filters.join(" and ") : undefined;
  }

  public async getPage(request: IAssetListPageRequest): Promise<IAssetListPage> {
    const pageSize = Math.min(Math.max(Math.floor(request.pageSize) || 10, 1), 100);
    const select = [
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
      "Status",
    ];
    const keyword = request.keyword?.trim();
    const baseFilter = this.buildPageFilter(request);
    const result = request.nextLink
      ? await this.getItemsByUrl<any>(request.nextLink)
      : keyword
        ? await this.searchPage(keyword, baseFilter, select, pageSize)
        : await this.getItems<any>(this.getConfiguredListTitle(), {
          select,
          expand: ["VendorId"],
          filter: baseFilter,
          orderBy: [{ field: "DeviceCode", ascending: true }],
          top: pageSize,
        });

    return {
      items: (await this.applyImportedSupportPeriods(result.items)).map((item) => AssetMapper.mapAsset(item)),
      nextLink: result.nextLink,
    };
  }

  private async applyImportedSupportPeriods(items: any[]): Promise<any[]> {
    const periods = await readDeviceSupportPeriods(this, items.map(item => Number(item.Id)));
    const byDevice = new Map<number, typeof periods>();
    periods.forEach(period => {
      const id = Number(period.DeviceId?.Id);
      const rows = byDevice.get(id) || [];
      rows.push(period);
      byDevice.set(id, rows);
    });
    return items.map(item => {
      const period = latestDeviceSupportPeriod(byDevice.get(Number(item.Id)) || []);
      return { ...item, relationSupportStartAt: period?.SupportStartAt, relationSupportEndAt: period?.SupportEndAt };
    });
  }

  private async searchPage(
    keyword: string,
    baseFilter: string | undefined,
    select: string[],
    pageSize: number,
  ): Promise<{ items: any[]; nextLink?: string }> {
    const escaped = this.escapeODataLiteral(keyword);
    const query = (filter: string) => this.getItems<any>(this.getConfiguredListTitle(), {
      select,
      expand: ["VendorId"],
      filter: baseFilter ? `(${baseFilter}) and (${filter})` : filter,
      orderBy: [{ field: "DeviceCode", ascending: true }],
      top: pageSize,
    });
    const exactPages = await Promise.all(["DeviceCode", "SerialNumberNormalized"]
      .map((field) => query(`${field} eq '${escaped}'`)));
    const exactItems = new Map<number, any>();
    exactPages.forEach((page) => page.items.forEach((item) => exactItems.set(Number(item.Id), item)));
    if (exactItems.size) return { items: Array.from(exactItems.values()).slice(0, pageSize) };

    const pages = await Promise.all(AssetRepository.SEARCH_FIELDS.map((field) => {
      const prefixFilter = `startswith(${field},'${escaped}')`;
      return query(prefixFilter);
    }));
    const items = new Map<number, any>();
    pages.forEach((page) => page.items.forEach((item) => items.set(Number(item.Id), item)));
    return {
      items: Array.from(items.values())
        .sort((left, right) => String(left.DeviceCode || "").localeCompare(String(right.DeviceCode || "")))
        .slice(0, pageSize),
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
    const items = await this.getAllItems<{ Id?: unknown }>(this.getConfiguredListTitle(), {
      select: ["Id"],
      top: 4999,
    });
    return items.length;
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
    let operatingCount = 0, replacedCount = 0, retiredCount = 0;
    let supportActiveCount = 0, supportExpiredCount = 0, supportNotPurchasedCount = 0;

    const result = await this.getAllItems<any>(this.getConfiguredListTitle(), {
      select: ["Id", "Status"],
      top: 4999
    });
    const assets = await this.applyImportedSupportPeriods(result);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    assets.forEach((item) => {
      const status = normalizeSupportAssetStatus(item.Status);
      if (!status) throw new Error(`Trạng thái thiết bị #${item.Id} không hợp lệ để thống kê.`);
      if (status === "Operating") operatingCount++;
      else if (status === "Returned") replacedCount++;
      else if (status === "Replaced" || status === "Retired") retiredCount++;

      if (item.relationSupportEndAt) {
        const endAt = new Date(item.relationSupportEndAt);
        if (endAt >= today) supportActiveCount++;
        else supportExpiredCount++;
      } else {
        supportNotPurchasedCount++;
      }
    });

    const metrics = {
      totalCount: assets.length,
      operatingCount,
      replacedCount,
      retiredCount,
      supportActiveCount,
      supportExpiredCount,
      supportNotPurchasedCount,
    };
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
    return (await this.applyImportedSupportPeriods(items)).map((item) => AssetMapper.mapAsset(item));
  }

  public async getDeviceTypeChoices(): Promise<string[]> {
    return ["Switch", "Router", "Firewall", "Server"];
  }


  public async getStatusChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Status");
      const normalized = Array.from(new Set((choices || [])
        .map(normalizeSupportAssetStatus)
        .filter((status): status is NonNullable<typeof status> => Boolean(status) && status !== "Replaced")));
      return normalized.length > 0 ? normalized : ["Operating", "Returned", "Retired"];
    } catch {
      return ["Operating", "Returned", "Retired"];
    }
  }

  public async getById(id: number): Promise<IAsset | undefined> {
    const item = await this.getItemById<any>(this.getConfiguredListTitle(), id);
    if (!item) return undefined;
    const [enriched] = await this.applyImportedSupportPeriods([item]);
    return AssetMapper.mapAsset(enriched);
  }

  public async create(draft: IAssetDraft): Promise<IAsset> {
    const created = await this.commandRepo.create(draft);
    return await this.getById(created.id) || created;
  }

  public async update(id: number, draft: IAssetDraft): Promise<IAsset> {
    const updated = await this.commandRepo.update(id, draft);
    return await this.getById(updated.id) || updated;
  }
}
