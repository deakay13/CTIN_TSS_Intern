import type ListRepository from "@core/repositories/ListRepository";

export class AssetLookupHelper {
  public static async resolveVendorId(repo: ListRepository, vendorNameOrCode: string): Promise<number | undefined> {
    if (!vendorNameOrCode) return undefined;
    const num = Number(vendorNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    const target = vendorNameOrCode.trim().toLowerCase();
    try {
      let vendors: any[] = [];
      try {
        vendors = await repo.getAllItems<any>("TSS_Vendor");
      } catch {
        vendors = await repo.getAllItems<any>("TSS_Vendors");
      }
      if (!vendors || vendors.length === 0) return undefined;

      let match = vendors.find(
        (v) =>
          (v.VendorID && String(v.VendorID).trim().toLowerCase() === target) ||
          (v.VendorCode && String(v.VendorCode).trim().toLowerCase() === target) ||
          (v.VendorName && String(v.VendorName).trim().toLowerCase() === target)
      );
      if (!match) {
        match = vendors.find(
          (v) =>
            (v.VendorID && String(v.VendorID).trim().toLowerCase().includes(target)) ||
            (v.VendorCode && String(v.VendorCode).trim().toLowerCase().includes(target)) ||
            (v.VendorName && String(v.VendorName).trim().toLowerCase().includes(target)) ||
            target.includes(String(v.VendorName || "").trim().toLowerCase()) ||
            target.includes(String(v.VendorID || "").trim().toLowerCase()) ||
            target.includes(String(v.VendorCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : undefined;
    } catch {
      // ignore
    }
    return undefined;
  }
}
