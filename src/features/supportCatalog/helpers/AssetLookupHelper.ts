import type ListRepository from "@core/repositories/ListRepository";

export class AssetLookupHelper {
  public static async resolveVendorId(repo: ListRepository, vendorNameOrCode: string): Promise<number | undefined> {
    if (!vendorNameOrCode) return undefined;
    const num = Number(vendorNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    const target = vendorNameOrCode.trim().toLowerCase();
    try {
      const vendors = await repo.getAllItems<any>("TSS_Vendor", { select: ["Id", "VendorID", "VendorName"], top: 500 });
      if (!vendors || vendors.length === 0) return undefined;

      const matches = vendors.filter(v => String(v.VendorID || "").trim().toLowerCase() === target || String(v.VendorName || "").trim().toLowerCase() === target);
      return matches.length === 1 ? matches[0].Id : undefined;
    } catch {
      // ignore
    }
    return undefined;
  }
}
