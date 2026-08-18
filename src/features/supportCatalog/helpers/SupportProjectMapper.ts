import type { ISupportProject } from "../models/ISupportProject";

export class SupportProjectMapper {
  public static mapProject(item: any): ISupportProject {
    let customerName = "";
    if (typeof item.CustomerId === "object" && item.CustomerId) {
      customerName = item.CustomerId.Title || item.CustomerId.CustomerName || item.CustomerId.CustomerCode || "";
    } else if (typeof item.CustomerName === "string" && item.CustomerName.trim()) {
      customerName = item.CustomerName.trim();
    } else if (typeof item.CustomerId === "string" && item.CustomerId.trim()) {
      customerName = item.CustomerId.trim();
    } else {
      customerName = item.CustomerIdId ? `Khách hàng #${item.CustomerIdId}` : "Chưa chọn Khách hàng";
    }

    const customerId = item.CustomerIdId || (typeof item.CustomerId === "number" ? item.CustomerId : undefined);
    
    const deviceLookups = this.lookupCollection(item.DeviceId);
    const firstDevice = deviceLookups[0];
    let deviceName = "";
    let devicePartNumber = "";
    let deviceSerialNumber = "";
    if (firstDevice) {
      deviceName = firstDevice.Title || firstDevice.AssetCode || firstDevice.DeviceName || "";
      devicePartNumber = firstDevice.PartNumber || "";
      deviceSerialNumber = firstDevice.SerialNumberNormalized || firstDevice.SerialNumber || "";
    }
    const deviceId = this.lookupIds(item.DeviceIdId)[0]
      || this.lookupIds(item.DeviceId)[0]
      || (typeof item.DeviceId === "number" ? item.DeviceId : undefined);

    let poCode = "";
    if (typeof item.POId === "object" && item.POId) {
      poCode = item.POId.Title || item.POId.POCode || "";
    }
    const poId = item.POIdId || (typeof item.POId === "number" ? item.POId : undefined);

    let vendorID = "";
    if (typeof item.VendorId === "object" && item.VendorId) {
      vendorID = item.VendorId.VendorID || "";
    }
    const vendorId = item.VendorIdId || (typeof item.VendorId === "number" ? item.VendorId : undefined);

    const customerServiceStartAt = this.getOptionalDate(item, "ServiceStartDate");
    const customerServiceEndAt = this.getOptionalDate(item, "ServiceEndDate");
    const vendorServiceStartAt = this.getOptionalDate(item, "SupStartDate");
    const vendorServiceEndAt = this.getOptionalDate(item, "SupEndDate");

    return {
      id: typeof item.Id === "number" ? item.Id : 0,
      code: typeof item.ProjectCode === "string" ? item.ProjectCode : "",
      projectName: typeof item.ProjectName === "string" ? item.ProjectName : item.ProjectCode || "",
      customerName,
      customerId,
      customerServiceStartAt,
      customerServiceEndAt,
      vendorServiceStartAt,
      vendorServiceEndAt,
      deviceId,
      deviceName,
      devicePartNumber,
      deviceSerialNumber,
      poId,
      poCode,
      vendorId,
      vendorID,
      customerWarning: typeof item.CustomerWarning === "string" ? item.CustomerWarning : undefined,
      vendorWarning: typeof item.VendorWarning === "string" ? item.VendorWarning : undefined,
    };
  }

  public static getOptionalDate(item: any, field: string): Date | undefined {
    const value = item[field];
    if (typeof value !== "string" || !value) return undefined;
    const d = new Date(value);
    return isNaN(d.getTime()) ? undefined : d;
  }

  private static lookupCollection(value: any): any[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.results)) return value.results;
    if (value && typeof value === "object") return [value];
    return [];
  }

  private static lookupIds(value: any): number[] {
    return this.lookupCollection(value)
      .map((lookup) => typeof lookup === "number" ? lookup : Number(lookup?.Id))
      .filter((id) => Number.isInteger(id) && id > 0);
  }
}
