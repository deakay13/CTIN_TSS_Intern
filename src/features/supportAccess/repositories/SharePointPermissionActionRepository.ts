import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_PERMISSION_ACTIONS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  PERMISSION_ACTION_SELECT_FIELDS,
} from "../config/rbacSharePointSchema";
import { PermissionAction } from "../domain/models";
import { inferCategoryFromActionCode } from "../domain/policies";
import { IPermissionActionRepository } from "./interfaces/IPermissionActionRepository";
import { SharePointPermissionSetActionRepository } from "./SharePointPermissionSetActionRepository";

interface ISharePointPermissionActionListItem {
  Id?: number;
  Title?: string;
  ActionCode?: string;
}

export class SharePointPermissionActionRepository
  extends ListRepository
  implements IPermissionActionRepository
{
  private readonly junctionRepo: SharePointPermissionSetActionRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.junctionRepo = new SharePointPermissionSetActionRepository(context);
  }

  public async getActions(): Promise<PermissionAction[]> {
    const listTitle = ENV_TSS_PERMISSION_ACTIONS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ACTIONS_LIST_TITLE environment variable is missing.");
    }

    const items = await this.getAllItems<ISharePointPermissionActionListItem>(listTitle, {
      select: [...PERMISSION_ACTION_SELECT_FIELDS],
    });

    return items.map((item) => {
      const code = item.ActionCode || item.Title || "";
      return {
        id: item.Id || 0,
        actionCode: code,
        title: item.Title || code,
        category: inferCategoryFromActionCode(code),
      };
    });
  }

  public async createAction(action: {
    actionCode: string;
    title?: string;
  }): Promise<PermissionAction> {
    const listTitle = ENV_TSS_PERMISSION_ACTIONS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ACTIONS_LIST_TITLE environment variable is missing.");
    }

    const payload = {
      Title: action.title || action.actionCode,
      ActionCode: action.actionCode,
    };

    const createdItem = await this.addItem<ISharePointPermissionActionListItem>(listTitle, payload);
    const code = createdItem.ActionCode || action.actionCode;
    return {
      id: createdItem.Id || Date.now(),
      actionCode: code,
      title: createdItem.Title || action.title || code,
      category: inferCategoryFromActionCode(code),
    };
  }

  public async updateAction(
    code: string,
    action: {
      title?: string;
    }
  ): Promise<PermissionAction> {
    const listTitle = ENV_TSS_PERMISSION_ACTIONS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ACTIONS_LIST_TITLE environment variable is missing.");
    }

    const escapedCode = code.replace(/'/g, "''");
    const items = await this.getAllItems<ISharePointPermissionActionListItem>(listTitle, {
      select: [...PERMISSION_ACTION_SELECT_FIELDS],
      filter: `ActionCode eq '${escapedCode}' or Title eq '${escapedCode}'`,
      top: 1,
    });

    if (!items.length || !items[0].Id) {
      throw new Error(`Không tìm thấy Mã Hành động với mã "${code}" trên SharePoint`);
    }

    const existing = items[0];
    const payload: Partial<ISharePointPermissionActionListItem> = {};
    if (action.title !== undefined) payload.Title = action.title;

    await this.updateItem(listTitle, Number(existing.Id), payload);
    const actCode = existing.ActionCode || code;
    return {
      id: existing.Id,
      actionCode: actCode,
      title: action.title !== undefined ? action.title : (existing.Title || actCode),
      category: inferCategoryFromActionCode(actCode),
    };
  }

  public async deleteAction(code: string): Promise<void> {
    const listTitle = ENV_TSS_PERMISSION_ACTIONS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ACTIONS_LIST_TITLE environment variable is missing.");
    }

    const escapedCode = code.replace(/'/g, "''");
    const items = await this.getAllItems<ISharePointPermissionActionListItem>(listTitle, {
      select: [...PERMISSION_ACTION_SELECT_FIELDS],
      filter: `ActionCode eq '${escapedCode}' or Title eq '${escapedCode}'`,
      top: 1,
    });

    if (items.length && items[0].Id) {
      const actionId = Number(items[0].Id);
      // Clean up junction mappings referencing this action first
      await this.junctionRepo.deleteMappingsByActionId(actionId);
      await this.deleteItem(listTitle, actionId);
    }
  }
}
