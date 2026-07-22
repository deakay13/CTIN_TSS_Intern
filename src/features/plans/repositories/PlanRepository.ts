import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import type { IPlan, IPlanSPItem, IPlanInput, IPlanHistoryEvent } from "../models/IPlan";

function parseHistories(historiesStr?: string): IPlanHistoryEvent[] {
  if (!historiesStr) return [];
  try {
    return JSON.parse(historiesStr) || [];
  } catch {
    return [];
  }
}


const logger = createLogger("PlanRepository");

const LIST_TITLE = "LST_Plan";

const SELECT_FIELDS = [
  "Id", "Title", "Content", "ActivityType",
  "Category/Id", "Category/Title",
  "Progress/Id", "Progress/Title",
  "Status/Id", "Status/Title",
  "EndDate", "Author/EMail", "Author/Id", "Author/Title",
  "Created", "Modified", "Histories",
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
    createdByName: item.Author?.Title || "",
    histories: parseHistories(item.Histories),
    createdAt: item.Created || "",
    modifiedAt: item.Modified || "",
  };
}

export default class PlanRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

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
        orderBy: [{ field: "Modified", ascending: false }],
      });
      return items.map(mapPlan);
    } catch (err) {
      logger.error("getByCreator failed:", err);
      throw err;
    }
  }

  private appendHistory(
    existingHistoriesStr: string | undefined,
    action: string,
    details?: string
  ): string {
    const histories = parseHistories(existingHistoriesStr);
    const event: IPlanHistoryEvent = {
      action,
      timestamp: new Date().toISOString(),
      actorName: this.context.pageContext?.user?.displayName || "System",
      actorEmail: this.context.pageContext?.user?.email || "system@local",
      details,
    };
    histories.push(event);
    return JSON.stringify(histories);
  }

  public async addHistory(
    id: number,
    action: string,
    details?: string,
  ): Promise<void> {
    const oldItem = await this.getItemById<IPlanSPItem>(LIST_TITLE, id, {
      select: ["Histories"],
    });

    const histories = this.appendHistory(oldItem?.Histories, action, details);
    await this.updateItem(LIST_TITLE, id, { Histories: histories });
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
    const body: Record<string, unknown> = {
      Title: payload.title,
      Content: payload.content || "",
      ActivityType: payload.activityType,
    };
    if (payload.categoryId) body.CategoryId = payload.categoryId;
    if (payload.phaseId) body.ProgressId = payload.phaseId;
    if (payload.statusId) body.StatusId = payload.statusId;
    if (payload.endDate) body.EndDate = this.toISODateString(payload.endDate);

    body.Histories = this.appendHistory(undefined, "Khởi tạo kế hoạch", `Tạo mới kế hoạch: ${payload.title}`);

    const created = await this.addItem<IPlanSPItem>(LIST_TITLE, body);
    const refreshed = await this.getById(created.Id);
    if (!refreshed) throw new Error("Không thể tải kế hoạch sau khi tạo.");
    return refreshed;
  }

  public async update(id: number, payload: IPlanInput): Promise<IPlan> {
    const oldItem = await this.getItemById<IPlanSPItem>(LIST_TITLE, id, {
      select: ["Title", "Content", "ActivityType", "CategoryId", "ProgressId", "StatusId", "EndDate", "Histories"],
    });

    const body: Record<string, unknown> = {
      Title: payload.title,
      Content: payload.content || "",
      ActivityType: payload.activityType,
    };
    if (payload.categoryId !== undefined) body.CategoryId = payload.categoryId || null;
    if (payload.phaseId !== undefined) body.ProgressId = payload.phaseId || null;
    if (payload.statusId !== undefined) body.StatusId = payload.statusId || null;
    if (payload.endDate) body.EndDate = this.toISODateString(payload.endDate);
    else body.EndDate = null;

    const diffs: string[] = [];
    if (oldItem?.Title && oldItem.Title !== payload.title) diffs.push(`Tiêu đề`);
    if ((oldItem?.Content || "") !== (payload.content || "")) diffs.push(`Nội dung`);
    if (oldItem?.ActivityType !== payload.activityType) diffs.push(`Loại hoạt động`);
    if (oldItem?.Category?.Id !== payload.categoryId) diffs.push(`Công nghệ`);
    if (oldItem?.Progress?.Id !== payload.phaseId) diffs.push(`Giai đoạn`);
    if (oldItem?.Status?.Id !== payload.statusId) diffs.push(`Kết quả dự án`);
    
    // compare dates roughly 
    const oldDate = oldItem?.EndDate ? oldItem.EndDate.split("T")[0] : null;
    const newISODate = payload.endDate ? this.toISODateString(payload.endDate) : null;
    if (oldDate !== newISODate) diffs.push(`Ngày kết thúc`);

    let details = "Thay đổi thông tin chung";
    if (diffs.length > 0) {
      details = `Đã cập nhật các thông tin: ${diffs.join(", ")}`;
    }

    body.Histories = this.appendHistory(oldItem?.Histories, "Cập nhật kế hoạch", details);

    await this.updateItem(LIST_TITLE, id, body);
    const updated = await this.getById(id);
    if (!updated) throw new Error("Plan not found after update");
    return updated;
  }

  public async delete(id: number): Promise<void> {
    await this.deleteItem(LIST_TITLE, id);
  }

  public async removeCategoryReference(categoryId: number): Promise<void> {
    const items = await this.getAllItems<IPlanSPItem>(LIST_TITLE, {
      select: ["Id", "Category/Id", "Progress/Id", "Status/Id"],
      expand: ["Category", "Progress", "Status"],
    });

    const affected = items.filter(
      (w) =>
        w.Category?.Id === categoryId ||
        w.Progress?.Id === categoryId ||
        w.Status?.Id === categoryId
    );

    for (const w of affected) {
      const changes: Record<string, unknown> = {};
      if (w.Category?.Id === categoryId) changes.CategoryId = null;
      if (w.Progress?.Id === categoryId) changes.ProgressId = null;
      if (w.Status?.Id === categoryId) changes.StatusId = null;
      await this.updateItem(LIST_TITLE, w.Id, changes);
    }
  }
}
