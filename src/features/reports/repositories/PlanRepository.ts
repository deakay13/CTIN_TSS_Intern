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

  // ── Helper: chuẩn hóa date về ISO yyyy-mm-dd cho SharePoint ───────────────
  // DateField UI có thể trả về "31/03/2026" (dd/mm/yyyy) hoặc "2026-03-31" (ISO)
  private toISODateString(dateStr: string): string {
    if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return dateStr.substring(0, 10);
    const ddmmyyyy = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) return d.toISOString().substring(0, 10);
    return dateStr;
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
      const items = await this.getAllItems<IPlanSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Author/EMail eq '${email}'`,
      });
      return items.map(mapPlan);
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
    if (payload.endDate) body.EndDate = this.toISODateString(payload.endDate);

    const created = await this.addItem<IPlanSPItem>(LIST_TITLE, body);
    const refreshed = await this.getById(created.Id);
    if (!refreshed) throw new Error("Không thể tải kế hoạch sau khi tạo.");
    return refreshed;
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
    if (payload.endDate) body.EndDate = this.toISODateString(payload.endDate);

    await this.updateItem(LIST_TITLE, id, body);
    const updated = await this.getById(id);
    if (!updated) throw new Error("Plan not found after update");
    return updated;
  }

  public async delete(id: number): Promise<void> {
    await this.deleteItem(LIST_TITLE, id);
  }

  /**
   * Xử lý khi Danh mục (Category) bị xoá: gỡ category khỏi tất cả plan liên quan
   */
  public async removeCategoryReference(categoryId: number): Promise<void> {
    const items = await this.getAllItems<any>(LIST_TITLE, {
      select: ["Id", "Category/Id", "Progress/Id", "Status/Id"],
      expand: ["Category", "Progress", "Status"],
    });

    const affected = items.filter(w => 
      w.Category?.Id === categoryId ||
      w.Progress?.Id === categoryId ||
      w.Status?.Id === categoryId
    );

    for (const w of affected) {
      const changes: Record<string, any> = {};
      if (w.Category?.Id === categoryId) changes.CategoryId = null;
      if (w.Progress?.Id === categoryId) changes.ProgressId = null;
      if (w.Status?.Id === categoryId) changes.StatusId = null;

      await this.updateItem(LIST_TITLE, w.Id, changes);
    }
  }
}
