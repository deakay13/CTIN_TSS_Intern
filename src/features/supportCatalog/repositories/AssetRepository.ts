import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { ASSET_FIELDS } from "../config/supportCatalogSharePointSchema";
import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../models/IAsset";

type IAssetListItem = Record<string, string | number | undefined>;

export default class AssetRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getById(id: number): Promise<IAsset | undefined> {
    const item = await this.getItemById<IAssetListItem>(this.getConfiguredListTitle(), id, {
      select: Object.values(ASSET_FIELDS),
    });
    return item ? this.mapAsset(item) : undefined;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) {
      throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  private mapAsset(item: IAssetListItem): IAsset {
    return {
      id: this.getRequiredNumber(item, ASSET_FIELDS.id),
      assetCode: this.getRequiredString(item, ASSET_FIELDS.assetCode),
      supportProjectId: this.getRequiredNumber(item, ASSET_FIELDS.supportProjectId),
      serialNumber: this.getRequiredString(item, ASSET_FIELDS.serialNumber),
      vendorName: this.getOptionalString(item, ASSET_FIELDS.vendorName),
      partNumber: this.getOptionalString(item, ASSET_FIELDS.partNumber),
      installationLocation: this.getOptionalString(item, ASSET_FIELDS.installationLocation),
      warrantyEndAt: this.getOptionalDate(item, ASSET_FIELDS.warrantyEndAt),
      status: this.getStatus(item[ASSET_FIELDS.status]),
    };
  }

  private getStatus(value: string | number | undefined): AssetStatus {
    if (typeof value !== "string" || ASSET_STATUSES.indexOf(value as AssetStatus) < 0) {
      throw new Error("Asset has an invalid Status value.");
    }
    return value as AssetStatus;
  }

  private getRequiredString(item: IAssetListItem, field: string): string {
    const value = item[field];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Asset field '${field}' is required.`);
    }
    return value;
  }

  private getOptionalString(item: IAssetListItem, field: string): string | undefined {
    const value = item[field];
    return typeof value === "string" && value.trim() ? value : undefined;
  }

  private getRequiredNumber(item: IAssetListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") {
      throw new Error(`Asset field '${field}' is required.`);
    }
    return value;
  }

  private getOptionalDate(item: IAssetListItem, field: string): Date | undefined {
    const value = item[field];
    if (typeof value !== "string" || !value) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new Error(`Asset field '${field}' is not a valid date.`);
    }
    return date;
  }
}
