import type ListRepository from "@core/repositories/ListRepository";
import type { IAsset } from "../models/IAsset";
import type { IAssetDraft } from "../models/ISupportCatalogManagement";
import { AssetMapper } from "../helpers/AssetMapper";
import { ENV_TSS_DEVICES_LIST_TITLE } from "@config/EnvConfig";
import { selectSupportAssetStatusChoice } from "@features/supportCore";

export class AssetCommandRepository {
  public constructor(private readonly repo: ListRepository) {}

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) {
      throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  private async buildPayload(draft: IAssetDraft): Promise<Record<string, any>> {
    const vendorId = draft.vendorId;
    if (!Number.isSafeInteger(vendorId) || Number(vendorId) <= 0) throw new Error("Nhà cung cấp không hợp lệ.");
    return {
      DeviceCode: draft.assetCode,
      DeviceName: draft.assetName || draft.assetCode,
      SerialNumberNormalized: draft.serialNumber || undefined,
      PartNumber: draft.partNumber || "PN-GENERIC",
      InstallationLocation: draft.installationLocation || undefined,
      Status: selectSupportAssetStatusChoice(draft.status, await this.repo.getFieldChoices(this.getConfiguredListTitle(), "Status")),
      ...(vendorId ? { VendorIdId: vendorId } : {}),
    };
  }

  public async create(draft: IAssetDraft): Promise<IAsset> {
    const payload = await this.buildPayload(draft);
    const created = await this.repo.addItem<any>(this.getConfiguredListTitle(), payload);
    const fullAsset = await this.repo.getItemById(this.getConfiguredListTitle(), created.Id);
    return fullAsset ? AssetMapper.mapAsset(fullAsset) : AssetMapper.mapAsset(created);
  }

  public async update(id: number, draft: IAssetDraft): Promise<IAsset> {
    const payload = await this.buildPayload(draft);
    await this.repo.updateItem(this.getConfiguredListTitle(), id, payload);
    const updated = await this.repo.getItemById(this.getConfiguredListTitle(), id);
    return updated ? AssetMapper.mapAsset(updated) : { id, ...draft };
  }
}
