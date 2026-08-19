import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_CUSTOMERS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ISupportCategory } from "../models/ISupportCategory";
import type {
  ICategoryListPage,
  ICategoryListPageRequest,
  ISupportCategoryDraft,
} from "../models/ISupportCatalogManagement";

const CATEGORY_FIELDS = {
  id: "Id",
  code: "CustomerCode",
  name: "CustomerName",
  phone: "CustomerPhone",
  email: "CustomerEmail",
  region: "Region",
  serviceGroup: "ServiceGroup",
  isActive: "IsActive",
} as const;

type ICategoryItem = Record<string, string | number | boolean | undefined>;

export default class SupportCategoryRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<ISupportCategory[]> {
    let items: ICategoryItem[] = [];
    try {
      items = await this.getAllItems<ICategoryItem>(this.getConfiguredListTitle(), {
        select: ["Id", "CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "Region", "ServiceGroup", "IsActive"],
        orderBy: [{ field: "CustomerCode", ascending: true }],
      });
    } catch {
      try {
        items = await this.getAllItems<ICategoryItem>(this.getConfiguredListTitle(), {
          orderBy: [{ field: "CustomerCode", ascending: true }],
        });
      } catch {
        items = await this.getAllItems<ICategoryItem>(this.getConfiguredListTitle());
      }
    }
    return items.map((item) => this.mapCategory(item));
  }

  public async getPage(request: ICategoryListPageRequest): Promise<ICategoryListPage> {
    const pageSize = Math.min(Math.max(Math.floor(request.pageSize) || 10, 1), 100);
    const result = request.nextLink
      ? await this.getItemsByUrl<ICategoryItem>(request.nextLink)
      : await this.getItems<ICategoryItem>(this.getConfiguredListTitle(), {
        select: ["Id", "CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "Region", "ServiceGroup", "IsActive"],
        filter: this.buildPageFilter(request),
        keyword: request.keyword,
        keywordFields: ["CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail"],
        orderBy: [{ field: "CustomerCode", ascending: true }],
        top: pageSize,
      });

    return {
      items: result.items.map((item) => this.mapCategory(item)),
      nextLink: result.nextLink,
    };
  }

  public async getByCode(code: string): Promise<ISupportCategory | undefined> {
    const normalized = code.trim();
    if (!normalized) return undefined;
    const result = await this.getItems<ICategoryItem>(this.getConfiguredListTitle(), {
      select: ["Id", "CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "Region", "ServiceGroup", "IsActive"],
      filter: `CustomerCode eq '${this.escapeODataLiteral(normalized)}'`,
      top: 1,
    });
    return result.items[0] ? this.mapCategory(result.items[0]) : undefined;
  }

  public async getServiceGroupChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), CATEGORY_FIELDS.serviceGroup);
      return choices && choices.length > 0 ? choices : ["Bảo hành", "Sau dự án", "Hỗ trợ"];
    } catch {
      return ["Bảo hành", "Sau dự án", "Hỗ trợ"];
    }
  }

  public async getRegionChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), CATEGORY_FIELDS.region);
      return choices && choices.length > 0 ? choices : ["Toàn quốc", "Miền Bắc", "Miền Trung", "Miền Nam"];
    } catch {
      return ["Toàn quốc", "Miền Bắc", "Miền Trung", "Miền Nam"];
    }
  }

  public async create(draft: ISupportCategoryDraft): Promise<ISupportCategory> {
    const payload: Record<string, any> = {
      Title: draft.name || draft.code,
      [CATEGORY_FIELDS.code]: draft.code,
      [CATEGORY_FIELDS.name]: draft.name,
      [CATEGORY_FIELDS.phone]: draft.phone || "",
      [CATEGORY_FIELDS.email]: draft.email || "",
      [CATEGORY_FIELDS.region]: draft.region || "Toàn quốc",
      [CATEGORY_FIELDS.serviceGroup]: draft.serviceGroup || "Bảo hành",
      [CATEGORY_FIELDS.isActive]: draft.isActive,
    };
    let created: ICategoryItem;
    try {
      created = await this.addItem<ICategoryItem>(this.getConfiguredListTitle(), payload);
    } catch (error) {
      this.rethrowCustomerEmailDuplicate(error, draft.email);
    }
    const itemId = typeof created.Id === "number" ? created.Id : Number(created.Id);
    const fullCat = !isNaN(itemId) && itemId > 0 ? await this.getById(itemId) : undefined;
    return fullCat || this.mapCategory(created);
  }

  public async getById(id: number): Promise<ISupportCategory | undefined> {
    const item = await this.getItemById<ICategoryItem>(this.getConfiguredListTitle(), id);
    return item ? this.mapCategory(item) : undefined;
  }

  public async update(id: number, draft: ISupportCategoryDraft): Promise<ISupportCategory> {
    const payload: Record<string, any> = {
      Title: draft.name || draft.code,
      [CATEGORY_FIELDS.code]: draft.code,
      [CATEGORY_FIELDS.name]: draft.name,
      [CATEGORY_FIELDS.phone]: draft.phone || "",
      [CATEGORY_FIELDS.email]: draft.email || "",
      [CATEGORY_FIELDS.region]: draft.region || "Toàn quốc",
      [CATEGORY_FIELDS.serviceGroup]: draft.serviceGroup || "Bảo hành",
      [CATEGORY_FIELDS.isActive]: draft.isActive,
    };
    try {
      await this.updateItem(this.getConfiguredListTitle(), id, payload);
    } catch (error) {
      this.rethrowCustomerEmailDuplicate(error, draft.email);
    }
    const updated = await this.getById(id);
    return updated || { id, ...draft };
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_CUSTOMERS_LIST_TITLE) {
      throw new Error("TSS_CUSTOMERS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_CUSTOMERS_LIST_TITLE;
  }

  private buildPageFilter(request: ICategoryListPageRequest): string | undefined {
    const filters: string[] = [];
    if (request.customerCode?.trim()) {
      filters.push(`CustomerCode eq '${this.escapeODataLiteral(request.customerCode.trim())}'`);
    }
    if (request.region?.trim()) {
      filters.push(`Region eq '${this.escapeODataLiteral(request.region.trim())}'`);
    }
    if (request.serviceGroup?.trim()) {
      filters.push(`ServiceGroup eq '${this.escapeODataLiteral(request.serviceGroup.trim())}'`);
    }
    if (request.isActive !== undefined) {
      filters.push(`IsActive eq ${request.isActive ? 1 : 0}`);
    }
    return filters.length > 0 ? filters.join(" and ") : undefined;
  }

  private escapeODataLiteral(value: string): string {
    return value.replace(/'/g, "''");
  }

  private rethrowCustomerEmailDuplicate(error: unknown, email?: string): never {
    const message = error instanceof Error ? error.message : String(error);
    if (/SPDuplicateValuesFoundException/i.test(message) && /CustomerEmail/i.test(message)) {
      throw new Error(`Email "${email || "đã nhập"}" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.`);
    }
    throw error;
  }

  private mapCategory(item: ICategoryItem): ISupportCategory {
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
    const isActive = item[CATEGORY_FIELDS.isActive] !== false;

    return { id, code, name, phone, email, region, serviceGroup, isActive };
  }
}
