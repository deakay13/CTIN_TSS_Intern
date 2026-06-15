import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_SRM_TARGET_SITE_URL } from "@config/EnvConfig";
import { CATEGORY_LIST_TITLE } from "../config/constants";
import type { ICategory } from "../models/ICategory";
import type { ISPCategoryItem } from "@core/models";

export interface ICategoryInput {
  title: string;
  description: string;
  group: string;
  isStart?: boolean;
  isFinish?: boolean;
}

export default class CategoryRepository extends ListRepository {
  private static globalCategoryCache: ICategory[] | null = null;
  private static globalCategoryInflight: Promise<ICategory[]> | null = null;

  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
  }

  public static clearCache(): void {
    CategoryRepository.globalCategoryCache = null;
    CategoryRepository.globalCategoryInflight = null;
  }

  public async getAll(): Promise<ICategory[]> {
    if (CategoryRepository.globalCategoryCache) return CategoryRepository.globalCategoryCache;
    if (CategoryRepository.globalCategoryInflight) return CategoryRepository.globalCategoryInflight;

    CategoryRepository.globalCategoryInflight = this.fetchAll();
    try {
      return await CategoryRepository.globalCategoryInflight;
    } finally {
      CategoryRepository.globalCategoryInflight = null;
    }
  }

  private async fetchAll(): Promise<ICategory[]> {
    const items = await this.getAllItems<ISPCategoryItem>(CATEGORY_LIST_TITLE, {
      select: ["Id", "Title", "Description", "Group", "IsStart", "IsFinish", "Created", "Modified"],
      orderBy: [{ field: "Title", ascending: true }],
    });
    const result = items.map(this.mapCategory);
    CategoryRepository.globalCategoryCache = result;
    return result;
  }

  public async getById(id: number): Promise<ICategory | undefined> {
    const item = await this.getItemById<ISPCategoryItem>(CATEGORY_LIST_TITLE, id, {
      select: ["Id", "Title", "Description", "Group", "IsStart", "IsFinish", "Created", "Modified"],
    });
    return item ? this.mapCategory(item) : undefined;
  }

  public async checkExists(title: string, group: string, excludeId?: number): Promise<boolean> {
    let filter = `Title eq '${title.replace(/'/g, "''")}' and Group eq '${group}'`;
    if (excludeId !== undefined) {
      filter += ` and Id ne ${excludeId}`;
    }
    const items = await this.getAllItems<ISPCategoryItem>(CATEGORY_LIST_TITLE, {
      select: ["Id"],
      filter,
      top: 1,
    });
    return items.length > 0;
  }

  public async create(payload: ICategoryInput): Promise<ICategory> {
    CategoryRepository.clearCache();
    const created = await this.addItem<ISPCategoryItem>(CATEGORY_LIST_TITLE, {
      Title: payload.title,
      Description: payload.description,
      Group: payload.group,
      IsStart: payload.isStart === true,
      IsFinish: payload.isFinish === true,
    });
    return this.mapCategory(created);
  }

  public async update(
    id: number,
    payload: Partial<ICategoryInput>,
  ): Promise<ICategory> {
    CategoryRepository.clearCache();
    const data: Record<string, unknown> = {};
    if (payload.title !== undefined) data.Title = payload.title;
    if (payload.description !== undefined) data.Description = payload.description;
    if (payload.group !== undefined) data.Group = payload.group;
    if (payload.isStart !== undefined) data.IsStart = payload.isStart === true;
    if (payload.isFinish !== undefined) data.IsFinish = payload.isFinish === true;

    await this.updateItem<ISPCategoryItem>(CATEGORY_LIST_TITLE, id, data);

    // Fetch lại item để đảm bảo data đầy đủ và chính xác
    const refreshed = await this.getById(id);
    if (!refreshed) throw new Error(`Không tìm thấy danh mục #${id} sau khi cập nhật.`);
    return refreshed;
  }

  public async delete(id: number): Promise<void> {
    CategoryRepository.clearCache();
    await this.deleteItem(CATEGORY_LIST_TITLE, id);
  }

  private mapCategory = (item: ISPCategoryItem): ICategory => ({
    id: item.Id || 0,
    title: item.Title || "",
    description: item.Description || "",
    group: item.Group || "",
    isStart: item.IsStart === true,
    isFinish: item.IsFinish === true,
    created: item.Created || undefined,
    modified: item.Modified || undefined,
  });
}
