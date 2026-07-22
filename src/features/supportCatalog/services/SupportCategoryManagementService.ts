import type { ISupportCatalogManagement, ISupportCategoryDraft } from "../models/ISupportCatalogManagement";
import type { ISupportCategory } from "../models/ISupportCategory";

export default class SupportCategoryManagementService {
  public constructor(private readonly catalog: ISupportCatalogManagement) {}

  public async save(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory> {
    const code = draft.code.trim().toUpperCase();
    const name = draft.name.trim();
    if (!code) throw new Error("Support category code is required.");
    if (!name) throw new Error("Support category name is required.");
    const categories = await this.catalog.listCategories();
    if (categories.some((category) => category.id !== id && category.code === code)) {
      throw new Error("Support category code already exists.");
    }
    return this.catalog.saveCategory({ ...draft, code, name }, id);
  }
}
