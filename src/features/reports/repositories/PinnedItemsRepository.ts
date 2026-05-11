import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_SRM_TARGET_SITE_URL, ENV_REP_PINNED_ITEMS_LIST_TITLE } from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import type { IPinnedItems } from "../models/IPinnedItems";

const logger = createLogger("PinnedItemsRepository");

interface IPinnedItemsSPItem {
  Id: number;
  Title: string;
  PinnedProjectIds: string | null;
  PinnedPlanIds: string | null;
}

function parseIds(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === "number") : [];
  } catch {
    return [];
  }
}

function mapItem(item: IPinnedItemsSPItem): IPinnedItems {
  return {
    id: item.Id,
    userEmail: item.Title ?? "",
    projectIds: parseIds(item.PinnedProjectIds),
    planIds: parseIds(item.PinnedPlanIds),
  };
}

export default class PinnedItemsRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
  }

  public async getByUser(email: string): Promise<IPinnedItems | null> {
    try {
      const normalized = email.toLowerCase().replace(/'/g, "''");
      const items = await this.getAllItems<IPinnedItemsSPItem>(ENV_REP_PINNED_ITEMS_LIST_TITLE, {
        select: ["Id", "Title", "PinnedProjectIds", "PinnedPlanIds"],
        filter: `Title eq '${normalized}'`,
        top: 1,
      });
      if (items.length === 0) return null;
      return mapItem(items[0]);
    } catch (err) {
      logger.error("getByUser failed:", err);
      return null;
    }
  }

  /**
   * Lưu (tạo mới hoặc cập nhật) pinned items cho user.
   * Trả về id của bản ghi SP (dùng để cập nhật ref bên ngoài, không mutate param).
   */
  public async upsert(data: IPinnedItems): Promise<number> {
    const body = {
      Title: data.userEmail.toLowerCase(),
      PinnedProjectIds: JSON.stringify(data.projectIds),
      PinnedPlanIds: JSON.stringify(data.planIds),
    };

    try {
      if (data.id) {
        await this.updateItem(ENV_REP_PINNED_ITEMS_LIST_TITLE, data.id, body);
        return data.id;
      } else {
        const created = await this.addItem<IPinnedItemsSPItem>(ENV_REP_PINNED_ITEMS_LIST_TITLE, body);
        return created.Id; // ← trả về id, không mutate param
      }
    } catch (err) {
      logger.error("upsert failed:", err);
      throw err;
    }
  }
}
