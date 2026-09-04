import type { ISupportCategory } from "../models/ISupportCategory";
import type { ICategoryListPageRequest } from "../models/ISupportCatalogManagement";

export const CATEGORY_FIELDS = {
  id: "Id",
  code: "CustomerCode",
  name: "CustomerName",
  phone: "CustomerPhone",
  email: "CustomerEmail",
  region: "Region",
  serviceGroup: "ServiceGroup",
  isActive: "IsActive",
} as const;

export type ICategoryItem = Record<string, string | number | boolean | undefined>;

export const normalizeSupportCategoryActive = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLocaleLowerCase("vi-VN");
    if (["false", "0", "no", "inactive", "ngưng áp dụng", "không hoạt động"].includes(normalized)) {
      return false;
    }
    if (["true", "1", "yes", "active", "đang áp dụng", "hoạt động"].includes(normalized)) {
      return true;
    }
  }
  return true;
};

export class SupportCategoryHelper {
  public static buildPageFilter(request: ICategoryListPageRequest, escapeODataLiteral: (value: string) => string): string | undefined {
    const filters: string[] = [];
    if (request.customerCode?.trim()) {
      filters.push(`CustomerCode eq '${escapeODataLiteral(request.customerCode.trim())}'`);
    }
    if (request.region?.trim()) {
      filters.push(`Region eq '${escapeODataLiteral(request.region.trim())}'`);
    }
    if (request.serviceGroup?.trim()) {
      filters.push(`ServiceGroup eq '${escapeODataLiteral(request.serviceGroup.trim())}'`);
    }
    if (request.isActive !== undefined) {
      filters.push(`IsActive eq ${request.isActive ? 1 : 0}`);
    }
    return filters.length > 0 ? filters.join(" and ") : undefined;
  }

  public static mapCategory(item: ICategoryItem): ISupportCategory {
    const id = typeof item[CATEGORY_FIELDS.id] === "number" ? (item[CATEGORY_FIELDS.id] as number) : 0;
    const code = typeof item[CATEGORY_FIELDS.code] === "string" ? (item[CATEGORY_FIELDS.code] as string) : (typeof item["Title"] === "string" ? item["Title"] : "");
    const name = typeof item[CATEGORY_FIELDS.name] === "string" ? (item[CATEGORY_FIELDS.name] as string) : (typeof item["Title"] === "string" ? item["Title"] : "");
    
    const rawPhone = item[CATEGORY_FIELDS.phone] || item["Phone"] || item["Customer_x0020_Phone"] || item["SoDienThoai"];
    const phone = typeof rawPhone === "string" ? rawPhone.trim() : typeof rawPhone === "number" ? String(rawPhone) : "";

    const rawEmail = item[CATEGORY_FIELDS.email] || item["Email"] || item["Customer_x0020_Email"] || item["CustomerEmailAddress"];
    const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
    
    const rawRegion = item[CATEGORY_FIELDS.region];
    let region = "Toàn quốc";
    if (typeof rawRegion === "string" && rawRegion.trim()) {
      region = rawRegion.trim();
    } else if (rawRegion && typeof rawRegion === "object") {
      region = String((rawRegion as any).Value || (rawRegion as any).Title || (rawRegion as any).Label || "Toàn quốc").trim();
    }

    const serviceGroup = typeof item[CATEGORY_FIELDS.serviceGroup] === "string" ? (item[CATEGORY_FIELDS.serviceGroup] as string) : "Bảo hành";
    const isActive = normalizeSupportCategoryActive(item[CATEGORY_FIELDS.isActive]);

    return { id, code, name, phone, email, region, serviceGroup, isActive };
  }
}
