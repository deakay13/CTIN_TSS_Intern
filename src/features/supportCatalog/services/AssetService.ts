import { ASSET_STATUSES, type IAsset } from "../models/IAsset";
import type { IAssetDraft, ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import type { IMdmActionAuthorizer } from "./MdmAccessService";

export default class AssetService {
  public constructor(
    private readonly catalog: ISupportCatalogManagement,
    private readonly authorizer: IMdmActionAuthorizer,
  ) {}

  public async save(draft: IAssetDraft, id?: number): Promise<IAsset> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE);
    return this.saveValidated(draft, id);
  }

  public async replaceSerial(draft: IAssetDraft, id: number): Promise<IAsset> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_SERIAL_REPLACE);
    return this.saveValidated(draft, id);
  }

  private async saveValidated(draft: IAssetDraft, id?: number): Promise<IAsset> {
    let asset = this.normalize({ ...draft, assetCode: id === undefined ? draft.serialNumber || "" : draft.assetCode });

    if (id !== undefined) {
      const currentAsset = this.catalog.findAssetById
        ? await this.catalog.findAssetById(id)
        : (await this.catalog.listAssets()).find((item) => item.id === id);
      if (!currentAsset) throw new Error("Thiết bị cần cập nhật không còn tồn tại.");
      asset = { ...asset, assetCode: currentAsset.assetCode };
      if (currentAsset?.status === "Operating" && asset.status !== "Operating") {
        if (!this.catalog.hasOpenTickets) {
          throw new Error("Hệ thống chưa hỗ trợ kiểm tra Ticket trước khi đổi trạng thái Thiết bị.");
        }
        if (await this.catalog.hasOpenTickets({ deviceId: id })) {
          throw new Error("Không thể đổi trạng thái Thiết bị vì vẫn còn Ticket đang mở.");
        }
      }
    }

    if (asset.supportProjectId) {
      const projects = await this.catalog.listProjects();
      if (!projects.some((p) => p.id === asset.supportProjectId)) {
        throw new Error("Không tìm thấy Dự án / Hợp đồng liên kết của thiết bị này. Vui lòng chọn Dự án hợp lệ!");
      }
      if (!this.catalog.linkDevicesToProject) {
        throw new Error("Hệ thống chưa hỗ trợ lưu liên kết Dự án cho Thiết bị.");
      }
    }

    let fallbackAssets: readonly IAsset[] | undefined;
    const getFallbackAssets = async (): Promise<readonly IAsset[]> => {
      if (!fallbackAssets) fallbackAssets = await this.catalog.listAssets();
      return fallbackAssets;
    };
    const assetCodeExists = this.catalog.checkAssetCodeExists
      ? await this.catalog.checkAssetCodeExists(asset.assetCode, id)
      : (await getFallbackAssets()).some(
        (item) => item.id !== id && item.assetCode.toLowerCase() === asset.assetCode.toLowerCase(),
      );
    if (assetCodeExists) {
      throw new Error(`Serial Number "${asset.serialNumber}" trùng mã nhận diện của thiết bị đã có trên hệ thống.`);
    }

    const serialExists = asset.serialNumber && (this.catalog.checkSerialExists
      ? await this.catalog.checkSerialExists(asset.serialNumber, id)
      : (await getFallbackAssets()).some(
        (item) => item.id !== id && item.serialNumber?.toLowerCase() === asset.serialNumber?.toLowerCase(),
      ));
    if (serialExists) {
      throw new Error(`Số Serial "${asset.serialNumber}" đã tồn tại cho một thiết bị khác trên hệ thống!`);
    }

    const saved = await this.catalog.saveAsset(asset, id);
    if (asset.supportProjectId) {
      await this.catalog.linkDevicesToProject!(asset.supportProjectId, [asset.serialNumber || ""]);
      return { ...saved, supportProjectId: asset.supportProjectId };
    }
    return saved;
  }

  private normalize(draft: IAssetDraft): IAssetDraft {
    const assetCode = draft.assetCode.trim().toUpperCase();
    const assetName = draft.assetName ? draft.assetName.trim() : assetCode;
    const serialNumber = draft.serialNumber ? draft.serialNumber.trim().toUpperCase() : "";

    if (!assetCode) {
      throw new Error("Thiếu mã nhận diện nội bộ của thiết bị. Vui lòng tải lại thiết bị hoặc nhập Serial Number khi tạo mới.");
    }
    if (!assetName || assetName.length < 2 || assetName.length > 200) {
      throw new Error("Vui lòng nhập Tên Thiết bị (từ 2 đến 200 ký tự).");
    }

    if (!serialNumber) {
      throw new Error("Vui lòng nhập Số Serial (S/N) của thiết bị.");
    }
    if (!/^[A-Z0-9_-]{3,50}$/i.test(serialNumber)) {
      throw new Error("Số Serial chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 50 ký tự).");
    }
    if (!draft.partNumber || !draft.partNumber.trim()) {
      throw new Error("Vui lòng nhập Part Number của thiết bị.");
    }
    if (!Number.isSafeInteger(draft.vendorId) || Number(draft.vendorId) <= 0) {
      throw new Error("Vui lòng chọn Nhà cung cấp hợp lệ.");
    }
    if (ASSET_STATUSES.indexOf(draft.status) < 0) {
      throw new Error("Trạng thái thiết bị không hợp lệ.");
    }


    return {
      ...draft,
      warrantyStartAt: undefined,
      warrantyEndAt: undefined,
      assetCode,
      assetName,
      serialNumber,
      partNumber: draft.partNumber.trim(),
      vendorName: draft.vendorName ? draft.vendorName.trim() : "",
      installationLocation: draft.installationLocation ? draft.installationLocation.trim() : undefined,
    };
  }
}
