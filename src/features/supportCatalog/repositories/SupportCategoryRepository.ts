import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ISupportCategory, ISupportCategoryRepository } from "../models/ISupportCategory";

const CATEGORY_FIELDS = { id: "Id", code: "Code", name: "Title", isActive: "IsActive" } as const;
type ICategoryItem = Record<string, string | number | boolean | undefined>;

export default class SupportCategoryRepository
  extends ListRepository
  implements ISupportCategoryRepository
{
  public constructor(
    context: WebPartContext,
    private readonly listTitle?: string,
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async existsByCode(code: string): Promise<boolean> {
    const items = await this.getItems<ICategoryItem>(this.getConfiguredListTitle(), {
      select: [CATEGORY_FIELDS.id],
      filter: `${CATEGORY_FIELDS.code} eq '${code.replace(/'/g, "''")}'`,
      top: 1,
    });
    return items.items.length > 0;
  }

  public async getAll(): Promise<ISupportCategory[]> {
    const items = await this.getAllItems<ICategoryItem>(this.getConfiguredListTitle(), {
      select: Object.values(CATEGORY_FIELDS),
      orderBy: [{ field: CATEGORY_FIELDS.name, ascending: true }],
    });
    return items.map((item) => this.mapCategory(item));
  }

  private getConfiguredListTitle(): string {
    if (!this.listTitle) {
      throw new Error("Support category SharePoint List is unavailable.");
    }
    return this.listTitle;
  }

  private mapCategory(item: ICategoryItem): ISupportCategory {
    const id = item[CATEGORY_FIELDS.id];
    const code = item[CATEGORY_FIELDS.code];
    const name = item[CATEGORY_FIELDS.name];
    if (typeof id !== "number" || typeof code !== "string" || typeof name !== "string") {
      throw new Error("Support category item is incomplete.");
    }
    return { id, code, name, isActive: item[CATEGORY_FIELDS.isActive] === true };
  }
}
