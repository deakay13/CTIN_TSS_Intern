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

export default class AssetRepository extends ListRepository {
  private commandRepo: AssetCommandRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new AssetCommandRepository(this);
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) {
      throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  public async getPage(request: IAssetListPageRequest): Promise<IAssetListPage> {
    const pageSize = Math.min(Math.max(Math.floor(request.pageSize) || 10, 1), 100);
    const result = request.nextLink
      ? await this.getItemsByUrl<any>(request.nextLink)
      : await this.getFirstPage(pageSize);

    return {
      items: result.items.map((item) => AssetMapper.mapAsset(item)),
      nextLink: result.nextLink,
    };
  }

  private async getFirstPage(pageSize: number) {
    try {
      return await this.getItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "DeviceCode",
          "DeviceName",
          "SerialNumberNormalized",
          "VendorId/Id",
          "VendorId/VendorName",
          "VendorId/VendorID",
          "VendorIdId",
          "PartNumber",
          "InstallationLocation",
          "SupportStartAt",
          "SupportEndAt",
          "Status",
        ],
        expand: ["VendorId"],
        orderBy: [{ field: "DeviceCode", ascending: true }],
        top: pageSize,
      });
    } catch (err) {
      try {
        return await this.getItems<any>(this.getConfiguredListTitle(), {
          orderBy: [{ field: "DeviceCode", ascending: true }],
          top: pageSize,
        });
      } catch (fallbackError) {
        console.warn("[AssetRepository] Failed to fetch device page with fallback query.", { err, fallbackError });
        throw fallbackError;
      }
    }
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
          "VendorIdId",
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
        console.warn("[AssetRepository] Failed to fetch devices with fallback query.", { err, fallbackError });
        throw fallbackError;
      }
    }
    return items.map((item) => AssetMapper.mapAsset(item));
  }

  public async getDeviceTypeChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "DeviceType");
      return choices && choices.length > 0 ? choices : ["Switch", "Router", "Firewall", "Server"];
    } catch {
      return ["Switch", "Router", "Firewall", "Server"];
    }
  }


  public async getStatusChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Status");
      return choices && choices.length > 0 ? choices : ["Operating", "Replaced", "Returned", "Retired"];
    } catch {
      return ["Operating", "Replaced", "Returned", "Retired"];
    }
  }

  public async getById(id: number): Promise<IAsset | undefined> {
    const item = await this.getItemById<any>(this.getConfiguredListTitle(), id);
    return item ? AssetMapper.mapAsset(item) : undefined;
  }

  public async create(draft: IAssetDraft): Promise<IAsset> {
    return this.commandRepo.create(draft);
  }

  public async update(id: number, draft: IAssetDraft): Promise<IAsset> {
    return this.commandRepo.update(id, draft);
  }
}
