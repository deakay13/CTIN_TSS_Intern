import type ListRepository from "@core/repositories/ListRepository";
import type { IAsset } from "../models/IAsset";
import type { IAssetDraft } from "../models/ISupportCatalogManagement";
import { AssetMapper } from "../helpers/AssetMapper";
import { AssetLookupHelper } from "../helpers/AssetLookupHelper";
import { ENV_TSS_DEVICES_LIST_TITLE } from "@config/EnvConfig";

export class AssetCommandRepository {
  public constructor(private readonly repo: ListRepository) {}

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) {
      throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  public async create(draft: IAssetDraft): Promise<IAsset> {
    const basePayload: Record<string, any> = {
      DeviceCode: draft.assetCode,
      DeviceName: draft.assetName || draft.assetCode,
      SerialNumberNormalized: draft.serialNumber || undefined,
      PartNumber: draft.partNumber || "PN-GENERIC",
      InstallationLocation: draft.installationLocation || undefined,
      SupportStartAt: draft.warrantyStartAt?.toISOString(),
      SupportEndAt: draft.warrantyEndAt?.toISOString(),
      Status: draft.status,
      ProjectIdId: draft.supportProjectId || undefined,
    };



    let vendorId = draft.vendorId;
    if (!vendorId && draft.vendorName) {
      vendorId = await AssetLookupHelper.resolveVendorId(this.repo, draft.vendorName);
    }

    const vendorCandidates: Record<string, any>[] = [];
    if (vendorId) {
      vendorCandidates.push({ VendorIdId: vendorId });
      vendorCandidates.push({ VendorId: vendorId });
      vendorCandidates.push({ VendorIDId: vendorId });
      vendorCandidates.push({ VendorID: vendorId });
      vendorCandidates.push({ Vendor_x0020_IDId: vendorId });
      vendorCandidates.push({ Vendor_x0020_Id: vendorId });
      vendorCandidates.push({ HangId: vendorId });
      vendorCandidates.push({ HangSanXuatId: vendorId });
      vendorCandidates.push({ Hang_x0020_san_x0020_xuatId: vendorId });
      vendorCandidates.push({ ManufacturerId: vendorId });
    }
    vendorCandidates.push({});

    let created: any = null;
    let lastError: any = null;

    for (const vCandidate of vendorCandidates) {
      try {
        const payload = { ...basePayload, ...vCandidate };
        created = await this.repo.addItem<any>(this.getConfiguredListTitle(), payload);
        if (created) break;
      } catch (err: any) {
        lastError = err;
      }
    }

    if (!created) {
      throw lastError || new Error("Không thể tạo mục mới trong danh sách TSS_Devices.");
    }

    const fullAsset = await this.repo.getItemById(this.getConfiguredListTitle(), created.Id);
    return fullAsset ? AssetMapper.mapAsset(fullAsset) : AssetMapper.mapAsset(created);
  }

  public async update(id: number, draft: IAssetDraft): Promise<IAsset> {
    const basePayload: Record<string, any> = {
      DeviceCode: draft.assetCode,
      DeviceName: draft.assetName || draft.assetCode,
      SerialNumberNormalized: draft.serialNumber || undefined,
      PartNumber: draft.partNumber || "PN-GENERIC",
      InstallationLocation: draft.installationLocation || undefined,
      SupportStartAt: draft.warrantyStartAt?.toISOString(),
      SupportEndAt: draft.warrantyEndAt?.toISOString(),
      Status: draft.status,
      ProjectIdId: draft.supportProjectId || undefined,
    };



    let vendorId = draft.vendorId;
    if (!vendorId && draft.vendorName) {
      vendorId = await AssetLookupHelper.resolveVendorId(this.repo, draft.vendorName);
    }

    const vendorCandidates: Record<string, any>[] = [];
    if (vendorId) {
      vendorCandidates.push({ VendorIdId: vendorId });
      vendorCandidates.push({ VendorId: vendorId });
      vendorCandidates.push({ VendorIDId: vendorId });
      vendorCandidates.push({ VendorID: vendorId });
      vendorCandidates.push({ Vendor_x0020_IDId: vendorId });
      vendorCandidates.push({ Vendor_x0020_Id: vendorId });
      vendorCandidates.push({ HangId: vendorId });
      vendorCandidates.push({ HangSanXuatId: vendorId });
      vendorCandidates.push({ Hang_x0020_san_x0020_xuatId: vendorId });
      vendorCandidates.push({ ManufacturerId: vendorId });
    }

    vendorCandidates.push({});

    let updatedSuccess = false;
    let lastError: any = null;

    for (const vCandidate of vendorCandidates) {
      try {
        const payload = { ...basePayload, ...vCandidate };
        await this.repo.updateItem(this.getConfiguredListTitle(), id, payload);
        updatedSuccess = true;
        break;
      } catch (err: any) {
        lastError = err;
      }
    }

    if (!updatedSuccess) {
      throw lastError || new Error(`Không thể cập nhật thiết bị #${id}.`);
    }

    const updated = await this.repo.getItemById(this.getConfiguredListTitle(), id);
    return updated ? AssetMapper.mapAsset(updated) : { id, ...draft };
  }
}
