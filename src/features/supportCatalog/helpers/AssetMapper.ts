import { type AssetStatus, type IAsset } from "../models/IAsset";
import { normalizeSupportAssetStatus } from "@features/supportCore";
import { getVendorSupportStatus } from "./VendorSupportStatus";

export class AssetMapper {
  public static mapAsset(item: any): IAsset {
    const projObj = item.ProjectId || item.Project || item.SupportProject;
    const supportProjectId =
      typeof item.ProjectIdId === "number"
        ? item.ProjectIdId
        : typeof item.ProjectId === "number"
        ? item.ProjectId
        : typeof item.Project === "number"
        ? item.Project
        : typeof item.SupportProjectId === "number"
        ? item.SupportProjectId
        : typeof projObj === "object" && projObj
        ? projObj.Id || 0
        : 0;

    const projectName = typeof projObj === "object" && projObj ? projObj.ProjectName || projObj.Title : undefined;
    const projectCode = typeof projObj === "object" && projObj ? projObj.ProjectCode || projObj.Title : undefined;

    const custObj = item.CustomerId || item.Customer;
    const customerName = typeof custObj === "object" && custObj ? custObj.Title || custObj.CustomerName : undefined;

    const vendorObj = item.VendorId || item.Vendor;
    let vendorName = "";
    let vendorId: number | undefined = undefined;

    if (typeof vendorObj === "object" && vendorObj && vendorObj !== null) {
      vendorName = vendorObj.VendorName || vendorObj.VendorID || vendorObj.Title || "";
      vendorId = vendorObj.Id;
    } else {
      vendorId = typeof item.VendorIdId === "number" ? item.VendorIdId : undefined;
      vendorName = typeof item.Vendor_x0020_Name === "string" ? item.Vendor_x0020_Name : "";
    }

    const warrantyStartAt = this.getOptionalDate(item, "relationSupportStartAt");
    const warrantyEndAt = this.getOptionalDate(item, "relationSupportEndAt");

    return {
      id: typeof item.Id === "number" ? item.Id : 0,
      assetCode: typeof item.DeviceCode === "string" ? item.DeviceCode : "",
      assetName: typeof item.DeviceName === "string" ? item.DeviceName : item.DeviceCode || "Thiết bị",
      supportProjectId,
      projectName,
      projectCode,
      customerName,
      serialNumber: typeof item.SerialNumberNormalized === "string" ? item.SerialNumberNormalized : "",
      vendorName,
      vendorId,
      partNumber: typeof item.PartNumber === "string" ? item.PartNumber : "PN-GENERIC",
      assetType: typeof item.DeviceType === "string" ? item.DeviceType : undefined,
      techGroup: typeof item.TechnologyGroup === "string" ? item.TechnologyGroup : undefined,
      installationLocation: typeof item.InstallationLocation === "string" ? item.InstallationLocation : undefined,
      warrantyStartAt,
      warrantyEndAt,
      vendorSupportStatus: getVendorSupportStatus(warrantyEndAt),
      status: this.getStatus(item.Status, item.Id),
    };
  }

  private static getStatus(value: unknown, deviceId: number): AssetStatus {
    const status = normalizeSupportAssetStatus(value);
    if (!status) throw new Error(`Trạng thái thiết bị #${deviceId} không hợp lệ. Vui lòng kiểm tra dữ liệu danh mục.`);
    return status === "Replaced" ? "Retired" : status;
  }

  private static getOptionalDate(item: any, field: string): Date | undefined {
    const value = item[field];
    if (!value) return undefined;
    const d = new Date(value);
    return isNaN(d.getTime()) ? undefined : d;
  }
}
