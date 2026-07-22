import { ASSET_STATUSES, type IAsset } from "../models/IAsset";
import type { IAssetDraft, ISupportCatalogManagement } from "../models/ISupportCatalogManagement";

const requiredText = (value: string, label: string): string => {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized;
};

export default class AssetService {
  public constructor(private readonly catalog: ISupportCatalogManagement) {}

  public async save(draft: IAssetDraft, id?: number): Promise<IAsset> {
    const asset = this.normalize(draft);
    const projects = await this.catalog.listProjects();
    if (!projects.some((project) => project.id === asset.supportProjectId)) {
      throw new Error("Support project for this asset was not found.");
    }
    const assets = await this.catalog.listAssets();
    if (assets.some((item) => item.id !== id && item.assetCode === asset.assetCode)) {
      throw new Error("Asset code already exists.");
    }
    if (assets.some((item) => item.id !== id && item.serialNumber === asset.serialNumber)) {
      throw new Error("Asset serial number already exists.");
    }
    return this.catalog.saveAsset(asset, id);
  }

  private normalize(draft: IAssetDraft): IAssetDraft {
    if (ASSET_STATUSES.indexOf(draft.status) < 0) throw new Error("Asset status is invalid.");
    return {
      ...draft,
      assetCode: requiredText(draft.assetCode, "Asset code").toUpperCase(),
      serialNumber: requiredText(draft.serialNumber, "Serial number").toUpperCase(),
      vendorName: draft.vendorName?.trim() || undefined,
      partNumber: draft.partNumber?.trim() || undefined,
      installationLocation: draft.installationLocation?.trim() || undefined,
    };
  }
}
