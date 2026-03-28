import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_SRM_TARGET_SITE_URL } from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import type { IPlan, IPlanSPItem, IPlanInput } from "../models/IWorklog";

const logger = createLogger("PlanRepository");

const LIST_TITLE = "LST_Plan";

const SELECT_FIELDS = [
  "Id", "Title", "Content", "ActivityType",
  "Category/Id", "Category/Title",
  "Progress/Id", "Progress/Title",
  "Status/Id", "Status/Title",
  "EndDate", "Author/EMail",
  "Created", "Modified",
];

const EXPAND_FIELDS = ["Category", "Progress", "Status", "Author"];

function mapPlan(item: IPlanSPItem): IPlan {
  return {
    id: item.Id,
    title: item.Title || "",
    content: item.Content || "",
    activityType: (item.ActivityType as IPlan["activityType"]) || "Other",
    categoryId: item.Category?.Id,
    categoryTitle: item.Category?.Title,
    phaseId: item.Progress?.Id,
    phaseTitle: item.Progress?.Title,
    statusId: item.Status?.Id,
    statusTitle: item.Status?.Title,
    endDate: item.EndDate || undefined,
    createdByEmail: item.Author?.EMail || "",
    createdAt: item.Created || "",
    modifiedAt: item.Modified || "",
  };
}

export default class PlanRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
  }

  public async getAll(): Promise<IPlan[]> {
    try {
      const items = await this.getAllItems<IPlanSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        orderBy: [{ field: "Modified", ascending: false }],
      });
      return items.map(mapPlan);
    } catch (err) {
      logger.error("getAll failed:", err);
      throw err;
    }
  }

  public async getByCreator(email: string): Promise<IPlan[]> {
    try {
      const all = await this.getAll();
      return all.filter((p) => p.createdByEmail.toLowerCase() === email.toLowerCase());
    } catch (err) {
      logger.error("getByCreator failed:", err);
      throw err;
    }
  }

  public async getById(id: number): Promise<IPlan | undefined> {
    try {
      const item = await this.getItemById<IPlanSPItem>(LIST_TITLE, id, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
      });
      return item ? mapPlan(item) : undefined;
    } catch (err) {
      logger.error("getById failed:", err);
      throw err;
    }
  }

  public async create(payload: IPlanInput): Promise<IPlan> {
    const body: Record<string, any> = {
      Title: payload.title,
      Content: payload.content || "",
      ActivityType: payload.activityType,
    };
    if (payload.categoryId) body.CategoryId = payload.categoryId;
    if (payload.phaseId) body.ProgressId = payload.phaseId;
    if (payload.statusId) body.StatusId = payload.statusId;
    if (payload.endDate) body.EndDate = payload.endDate;

    const created = await this.addItem<IPlanSPItem>(LIST_TITLE, body);
    return mapPlan(created);
  }

  public async update(id: number, payload: IPlanInput): Promise<IPlan> {
    const body: Record<string, any> = {
      Title: payload.title,
      Content: payload.content || "",
      ActivityType: payload.activityType,
    };
    if (payload.categoryId) body.CategoryId = payload.categoryId;
    if (payload.phaseId) body.ProgressId = payload.phaseId;
    if (payload.statusId) body.StatusId = payload.statusId;
    if (payload.endDate) body.EndDate = payload.endDate;

    await this.updateItem(LIST_TITLE, id, body);
    const updated = await this.getById(id);
    if (!updated) throw new Error("Plan not found after update");
    return updated;
  }

  public async delete(id: number): Promise<void> {
    await this.deleteItem(LIST_TITLE, id);
  }
}
