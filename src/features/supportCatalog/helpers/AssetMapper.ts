import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../models/IAsset";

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

    const vendorObj = item.VendorId || item.VendorID || item.Vendor || item.Vendor_x0020_ID || item.Hang || item.HangSanXuat || item.Manufacturer;
    let vendorName = "";
    if (typeof vendorObj === "object" && vendorObj && vendorObj !== null) {
      vendorName = vendorObj.VendorName || vendorObj.VendorID || vendorObj.VendorCode || vendorObj.Title || (typeof vendorObj.Id === "number" ? `Hãng #${vendorObj.Id}` : "");
    } else if (typeof item.VendorName === "string" && item.VendorName.trim()) {
      vendorName = item.VendorName.trim();
    } else if (typeof item.Vendor_x0020_Name === "string" && item.Vendor_x0020_Name.trim()) {
      vendorName = item.Vendor_x0020_Name.trim();
    } else if (typeof item.Vendor === "string" && item.Vendor.trim()) {
      vendorName = item.Vendor.trim();
    } else if (typeof item.Hang === "string" && item.Hang.trim()) {
      vendorName = item.Hang.trim();
    } else if (typeof item.HangSanXuat === "string" && item.HangSanXuat.trim()) {
      vendorName = item.HangSanXuat.trim();
    } else {
      const vId =
        typeof item.VendorIdId === "number"
          ? item.VendorIdId
          : typeof item.VendorIDId === "number"
          ? item.VendorIDId
          : typeof item.VendorId === "number"
          ? item.VendorId
          : typeof item.Vendor_x0020_IDId === "number"
          ? item.Vendor_x0020_IDId
          : typeof item.HangId === "number"
          ? item.HangId
          : typeof item.HangSanXuatId === "number"
          ? item.HangSanXuatId
          : typeof item.ManufacturerId === "number"
          ? item.ManufacturerId
          : undefined;
      vendorName = vId ? `Hãng #${vId}` : "";
    }
    const vendorId =
      typeof item.VendorIdId === "number"
        ? item.VendorIdId
        : typeof item.VendorIDId === "number"
        ? item.VendorIDId
        : typeof item.VendorId === "number"
        ? item.VendorId
        : typeof item.VendorId === "object" && item.VendorId
        ? item.VendorId.Id
        : typeof item.Vendor_x0020_IDId === "number"
        ? item.Vendor_x0020_IDId
        : typeof item.HangId === "number"
        ? item.HangId
        : typeof item.HangSanXuatId === "number"
        ? item.HangSanXuatId
        : typeof item.ManufacturerId === "number"
        ? item.ManufacturerId
        : typeof vendorObj === "object" && vendorObj
        ? vendorObj.Id
        : undefined;

    return {
      id: typeof item.Id === "number" ? item.Id : 0,
      assetCode: typeof item.DeviceCode === "string" ? item.DeviceCode : "",
      assetName: typeof item.DeviceName === "string" ? item.DeviceName : item.DeviceCode || "Thiết bị",
      assetType: typeof item.DeviceType === "string" ? item.DeviceType : "Switch",
      techGroup: typeof item.TechnologyGroup === "string" ? item.TechnologyGroup : undefined,
      supportProjectId,
      projectName,
      projectCode,
      customerName,
      serialNumber: typeof item.SerialNumberNormalized === "string" ? item.SerialNumberNormalized : "",
      vendorName,
      vendorId,
      partNumber: typeof item.PartNumber === "string" ? item.PartNumber : "PN-GENERIC",
      installationLocation: typeof item.InstallationLocation === "string" ? item.InstallationLocation : undefined,
      warrantyStartAt: this.getOptionalDate(item, "SupportStartAt"),
      warrantyEndAt: this.getOptionalDate(item, "SupportEndAt"),
      status: this.getStatus(item.Status),
    };
  }

  private static getStatus(value: any): AssetStatus {
    if (typeof value !== "string" || ASSET_STATUSES.indexOf(value as AssetStatus) < 0) {
      return "Operating";
    }
    return value as AssetStatus;
  }

  private static getOptionalDate(item: any, field: string): Date | undefined {
    const value = item[field];
    if (!value) return undefined;
    const d = new Date(value);
    return isNaN(d.getTime()) ? undefined : d;
  }
}
