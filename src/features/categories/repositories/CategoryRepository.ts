import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_PROJECT_TARGET_SITE_URL } from "@config/EnvConfig";
import { CATEGORY_LIST_TITLE } from "../config/constants";
import type { ICategory } from "../models/ICategory";

export interface ICategoryInput {
  title: string;
  description: string;
  group: string;
  isStart?: boolean;
  isFinish?: boolean;
}

export default class CategoryRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_PROJECT_TARGET_SITE_URL);
  }

  public async getAll(): Promise<ICategory[]> {
    const items = await this.getAllItems<any>(CATEGORY_LIST_TITLE, {
      select: ["Id", "Title", "Description", "Group", "IsStart", "IsFinish", "Created", "Modified"],
      orderBy: [{ field: "Title", ascending: true }],
    });
    return items.map(this.mapCategory);
  }

  public async getById(id: number): Promise<ICategory | undefined> {
    const item = await this.getItemById<any>(CATEGORY_LIST_TITLE, id, {
      select: ["Id", "Title", "Description", "Group", "IsStart", "IsFinish", "Created", "Modified"],
    });
    return item ? this.mapCategory(item) : undefined;
  }

  public async checkExists(title: string, group: string, excludeId?: number): Promise<boolean> {
    let filter = `Title eq '${title.replace(/'/g, "''")}' and Group eq '${group}'`;
    if (excludeId !== undefined) {
      filter += ` and Id ne ${excludeId}`;
    }
    const items = await this.getAllItems<any>(CATEGORY_LIST_TITLE, {
      select: ["Id"],
      filter,
      top: 1,
    });
    return items.length > 0;
  }

  public async create(payload: ICategoryInput): Promise<ICategory> {
    const created = await this.addItem<any>(CATEGORY_LIST_TITLE, {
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
    const data: Record<string, any> = {};
    if (payload.title !== undefined) data.Title = payload.title;
    if (payload.description !== undefined) data.Description = payload.description;
    if (payload.group !== undefined) data.Group = payload.group;
    if (payload.isStart !== undefined) data.IsStart = payload.isStart === true;
    if (payload.isFinish !== undefined) data.IsFinish = payload.isFinish === true;

    await this.updateItem<any>(CATEGORY_LIST_TITLE, id, data);

    // Fetch lại item để đảm bảo data đầy đủ và chính xác
    const refreshed = await this.getById(id);
    if (!refreshed) throw new Error(`Không tìm thấy danh mục #${id} sau khi cập nhật.`);
    return refreshed;
  }

  public async delete(id: number): Promise<void> {
    await this.deleteItem(CATEGORY_LIST_TITLE, id);
  }

  private mapCategory = (item: any): ICategory => ({
    id: item.Id || item.ID || 0,
    title: item.Title || "",
    description: item.Description || "",
    group: item.Group || "",
    isStart: item.IsStart === true,
    isFinish: item.IsFinish === true,
    created: item.Created || undefined,
    modified: item.Modified || undefined,
  });
}
