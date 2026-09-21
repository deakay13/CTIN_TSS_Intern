import type { ISupportProject } from "../models/ISupportProject";
import { CustomerServiceWarningPolicy } from "../policies/CustomerServiceWarningPolicy";
import { normalizeRegionCode, type SupportRegion } from "@features/supportCore";

export class SupportProjectMapper {
  public static mapProject(item: any, now: Date = new Date()): ISupportProject {
    let customerName = "";
    let customerCode = "";
    if (typeof item.CustomerId === "object" && item.CustomerId) {
      customerName = item.CustomerId.Title || item.CustomerId.CustomerName || item.CustomerId.CustomerCode || "";
      customerCode = item.CustomerId.CustomerCode || "";
    } else if (typeof item.CustomerName === "string" && item.CustomerName.trim()) {
      customerName = item.CustomerName.trim();
    } else if (typeof item.CustomerId === "string" && item.CustomerId.trim()) {
      customerName = item.CustomerId.trim();
    } else {
      customerName = item.CustomerIdId ? `Khách hàng #${item.CustomerIdId}` : "Chưa chọn Khách hàng";
    }

    const customerId = item.CustomerIdId
      || this.lookupIds(item.CustomerId)[0]
      || (typeof item.CustomerId === "number" ? item.CustomerId : undefined);
    
    const deviceLookups = this.lookupCollection(item.DeviceId);
    const firstDevice = deviceLookups[0];
    let deviceName = "";
    let devicePartNumber = "";
    let deviceSerialNumber = "";
    if (firstDevice) {
      const deviceCodes = deviceLookups
        .map((device) => device.DeviceCode || device.Title || device.AssetCode || device.DeviceName || "")
        .filter((code): code is string => Boolean(code));
      const uniqueDeviceCodes = Array.from(new Set(deviceCodes));
      deviceName = uniqueDeviceCodes.length > 3
        ? `${uniqueDeviceCodes.slice(0, 3).join("; ")}; ...`
        : uniqueDeviceCodes.join("; ");
      devicePartNumber = firstDevice.PartNumber || "";
      deviceSerialNumber = firstDevice.SerialNumberNormalized || firstDevice.SerialNumber || "";
    }
    const deviceId = this.lookupIds(item.DeviceIdId)[0]
      || this.lookupIds(item.DeviceId)[0]
      || (typeof item.DeviceId === "number" ? item.DeviceId : undefined);
    const deviceIds = this.lookupIds(item.DeviceIdId).length > 0
      ? this.lookupIds(item.DeviceIdId)
      : this.lookupIds(item.DeviceId);
      
    const fullDevices = deviceLookups.map(d => ({
      id: d.Id || 0,
      name: d.DeviceName || d.DeviceCode || d.Title || d.AssetCode || ""
    })).filter(d => d.id > 0);

    const poLookups = this.lookupCollection(item.POId);
    const poCodes = poLookups
      .map((po) => po.POCode || po.Title || "")
      .filter((code): code is string => Boolean(code));
    const poCode = poCodes.length > 3
      ? `${poCodes.slice(0, 3).join("; ")}; ...`
      : poCodes.join("; ");
    const rawPoIds = this.lookupIds(item.POIdId);
    const poIds = rawPoIds.length > 0 ? rawPoIds : this.lookupIds(item.POId);
    const poId = poIds[0]
      || (typeof item.POId === "number" ? item.POId : undefined);

    let vendorID = "";
    if (typeof item.VendorId === "object" && item.VendorId) {
      vendorID = item.VendorId.VendorID || "";
    }
    const vendorId = item.VendorIdId
      || this.lookupIds(item.VendorId)[0]
      || (typeof item.VendorId === "number" ? item.VendorId : undefined);

    const slaDefinitionId = item.SlaDefinitionIdId
      || this.lookupIds(item.SlaDefinitionId)[0]
      || (typeof item.SlaDefinitionId === "number" ? item.SlaDefinitionId : undefined);
    const slaDefinitionLabel = typeof item.SlaDefinitionId === "object" && item.SlaDefinitionId
      ? item.SlaDefinitionId.SlaCode || item.SlaDefinitionId.Title || undefined
      : undefined;

    const customerServiceStartAt = this.getOptionalDate(item, "ServiceStartDate");
    const customerServiceEndAt = this.getOptionalDate(item, "ServiceEndDate");
    const vendorServiceStartAt = this.getOptionalDate(item, "SupStartDate");
    const vendorServiceEndAt = this.getOptionalDate(item, "SupEndDate");
    const customerWarning = CustomerServiceWarningPolicy.calculate(
      customerServiceEndAt,
      now,
    );
    const today = CustomerServiceWarningPolicy.getTodayStart(now);
    const isExpired = customerWarning === "EXPIRED";
    const isNotStarted = Boolean(
      customerServiceStartAt
      && CustomerServiceWarningPolicy.getTodayStart(customerServiceStartAt) > today,
    );
    const isDraft = customerName === "Chưa chọn Khách hàng" || customerName.startsWith("Khách hàng #");
    const administrativeIsActive = this.normalizeIsActive(item.IsActive);
    const etag = typeof item["@odata.etag"] === "string" && item["@odata.etag"].trim()
      ? item["@odata.etag"].trim()
      : typeof item.__metadata?.etag === "string" && item.__metadata.etag.trim()
        ? item.__metadata.etag.trim()
        : undefined;

    return {
      id: typeof item.Id === "number" ? item.Id : 0,
      code: typeof item.ProjectCode === "string" ? item.ProjectCode : "",
      projectName: typeof item.ProjectName === "string" ? item.ProjectName : item.ProjectCode || "",
      customerName,
      customerCode,
      customerId,
      customerServiceStartAt,
      customerServiceEndAt,
      vendorServiceStartAt,
      vendorServiceEndAt,
      deviceId,
      deviceIds,
      fullDevices,
      deviceName,
      devicePartNumber,
      deviceSerialNumber,
      poId,
      poIds,
      poCode,
      poCodes,
      vendorId,
      vendorID,
      slaDefinitionId,
      slaDefinitionLabel,
      customerWarning,
      vendorWarning: typeof item.VendorWarning === "string" ? item.VendorWarning : undefined,
      owningRegion: this.getSupportRegion(item.Region),
      administrativeIsActive,
      isActive: administrativeIsActive && !isDraft && !isExpired && !isNotStarted,
      status: isDraft ? "Draft" : isExpired ? "Expired" : (!administrativeIsActive || isNotStarted) ? "Inactive" : "Active",
      etag,
    };
  }

  public static getSupportRegion(value: unknown): SupportRegion | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;

    const normalized = normalizeRegionCode(value);
    if (normalized === "ALL" || normalized === "NATIONWIDE") return "All";
    if (normalized === "NORTH") return "North";
    if (normalized === "CENTRAL") return "Central";
    if (normalized === "SOUTH") return "South";

    const lower = value.trim().toLocaleLowerCase("vi-VN");
    if (lower.includes("hà nội") || lower.includes("ha noi")) return "North";
    if (lower.includes("đà nẵng") || lower.includes("da nang")) return "Central";
    if (lower.includes("hcm") || lower.includes("hồ chí minh") || lower.includes("ho chi minh")) return "South";
    return undefined;
  }

  public static formatRegionForSharePoint(value: unknown): string | undefined {
    const region = this.getSupportRegion(value);
    if (region === "All") return "Toàn quốc";
    if (region === "North") return "Miền Bắc";
    if (region === "Central") return "Miền Trung";
    if (region === "South") return "Miền Nam";
    return undefined;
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

  private static normalizeIsActive(value: unknown): boolean {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    if (typeof value === "string") {
      const normalized = value.trim().toLocaleLowerCase("vi-VN");
      if (["false", "0", "inactive", "ngưng áp dụng"].includes(normalized)) return false;
      if (["true", "1", "active", "đang áp dụng"].includes(normalized)) return true;
    }
    return true;
  }
}
