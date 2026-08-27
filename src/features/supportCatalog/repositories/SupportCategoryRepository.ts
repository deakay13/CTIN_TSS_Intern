import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";

import { ENV_TSS_CUSTOMERS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ISupportCategory } from "../models/ISupportCategory";
import type {
  ICategoryListPage,
  ICategoryListPageRequest,
  ISupportCategoryDraft,
} from "../models/ISupportCatalogManagement";
import { CATEGORY_FIELDS, ICategoryItem, SupportCategoryHelper } from "./SupportCategoryHelper";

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
    return items.map((item) => SupportCategoryHelper.mapCategory(item));
  }

  public async getPage(request: ICategoryListPageRequest): Promise<ICategoryListPage> {
    const pageSize = Math.min(Math.max(Math.floor(request.pageSize) || 10, 1), 100);
    const result = request.nextLink
      ? await this.getItemsByUrl<ICategoryItem>(request.nextLink)
      : await this.getItems<ICategoryItem>(this.getConfiguredListTitle(), {
        select: ["Id", "CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "Region", "ServiceGroup", "IsActive"],
        filter: SupportCategoryHelper.buildPageFilter(request, (val) => this.escapeODataLiteral(val)),
        keyword: request.keyword,
        keywordFields: ["CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail"],
        orderBy: [{ field: "CustomerCode", ascending: true }],
        top: pageSize,
      });

    return {
      items: result.items.map((item) => SupportCategoryHelper.mapCategory(item)),
      nextLink: result.nextLink,
    };
  }

  public async getTotalCount(): Promise<number> {
    const listTitle = this.getConfiguredListTitle().replace(/'/g, "''");
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')?$select=ItemCount`;
    const response = await this.context.spHttpClient.get(
      endpoint,
      SPHttpClient.configurations.v1,
      { headers: { Accept: "application/json;odata=nometadata" } },
    );
    if (!response.ok) {
      throw new Error(`Không thể tải tổng số khách hàng. Mã lỗi ${response.status}.`);
    }
    const data = await response.json();
    return data.ItemCount || 0;
  }

  public async getCategoryMetrics(): Promise<{ totalCount: number, activeCount: number, inactiveCount: number }> {
    const listTitle = this.getConfiguredListTitle().replace(/'/g, "''");
    let totalCount = 0;
    try {
      const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')?$select=ItemCount`;
      const response = await this.context.spHttpClient.get(
        endpoint,
        SPHttpClient.configurations.v1,
        { headers: { Accept: "application/json;odata=nometadata" } }
      );
      if (response.ok) {
        const data = await response.json();
        totalCount = data.ItemCount || 0;
      }
    } catch {}

    let activeCount = 0;
    try {
      const result = await this.getAllItems<{ Id: number }>(this.getConfiguredListTitle(), {
        select: ["Id"],
        filter: "IsActive eq 1",
        top: 4999
      });
      activeCount = result.length;
    } catch {}

    return {
      totalCount,
      activeCount,
      inactiveCount: Math.max(0, totalCount - activeCount)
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
    return result.items[0] ? SupportCategoryHelper.mapCategory(result.items[0]) : undefined;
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
    const itemId = typeof created!.Id === "number" ? created!.Id : Number(created!.Id);
    const fullCat = !isNaN(itemId) && itemId > 0 ? await this.getById(itemId) : undefined;
    return fullCat || SupportCategoryHelper.mapCategory(created!);
  }

  public async getById(id: number): Promise<ISupportCategory | undefined> {
    const item = await this.getItemById<ICategoryItem>(this.getConfiguredListTitle(), id);
    return item ? SupportCategoryHelper.mapCategory(item) : undefined;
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
}

