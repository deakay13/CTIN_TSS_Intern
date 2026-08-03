import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_PERMISSION_SET_ACTIONS_LIST_TITLE,
  ENV_TSS_PERMISSION_ACTIONS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  IPermissionSetActionRepository,
  IPermissionSetActionMapping,
} from "./interfaces/IPermissionSetActionRepository";

interface ISharePointPermissionSetActionItem {
  Id: number;
  PermissionSetId?: { Id: number; PermissionSetCode?: string; Title?: string } | number;
  PermissionActionId?: { Id: number; ActionCode?: string; Title?: string } | number;
}

interface ISharePointActionItem {
  Id: number;
  ActionCode?: string;
  Title?: string;
}

export class SharePointPermissionSetActionRepository
  extends ListRepository
  implements IPermissionSetActionRepository
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getMappingsBySetId(permissionSetId: number): Promise<IPermissionSetActionMapping[]> {
    const listTitle = ENV_TSS_PERMISSION_SET_ACTIONS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_SET_ACTIONS_LIST_TITLE environment variable is missing.");
    }

    const items = await this.getAllItems<ISharePointPermissionSetActionItem>(listTitle, {
      select: [
        "Id",
        "PermissionSetId/Id",
        "PermissionSetId/PermissionSetCode",
        "PermissionSetId/Title",
        "PermissionActionId/Id",
        "PermissionActionId/ActionCode",
        "PermissionActionId/Title",
      ],
      expand: ["PermissionSetId", "PermissionActionId"],
      filter: `PermissionSetIdId eq ${permissionSetId}`,
    });

    return items.map((item) => this.mapItem(item));
  }

  public async getMappingsBySetIds(permissionSetIds: number[]): Promise<Map<number, string[]>> {
    const resultMap = new Map<number, string[]>();
    const validIds = permissionSetIds.filter((id) => typeof id === "number" && id > 0);
    if (!validIds.length) return resultMap;

    const listTitle = ENV_TSS_PERMISSION_SET_ACTIONS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_SET_ACTIONS_LIST_TITLE environment variable is missing.");
    }

    const filterClause = validIds.map((id) => `PermissionSetIdId eq ${id}`).join(" or ");

    const items = await this.getAllItems<ISharePointPermissionSetActionItem>(listTitle, {
      select: [
        "Id",
        "PermissionSetId/Id",
        "PermissionSetId/PermissionSetCode",
        "PermissionActionId/Id",
        "PermissionActionId/ActionCode",
        "PermissionActionId/Title",
      ],
      expand: ["PermissionSetId", "PermissionActionId"],
      filter: filterClause,
    });

    const setIdsSet = new Set(validIds);
    for (const item of items) {
      const setId = typeof item.PermissionSetId === "object" ? item.PermissionSetId?.Id : item.PermissionSetId;
      if (setId && setIdsSet.has(setId)) {
        const actionObj = typeof item.PermissionActionId === "object" ? item.PermissionActionId : null;
        const actCode = actionObj?.ActionCode || actionObj?.Title || "";
        if (actCode) {
          const list = resultMap.get(setId) || [];
          list.push(actCode);
          resultMap.set(setId, list);
        }
      }
    }

    return resultMap;
  }

  public async getMappingsByActionId(permissionActionId: number): Promise<IPermissionSetActionMapping[]> {
    const listTitle = ENV_TSS_PERMISSION_SET_ACTIONS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_SET_ACTIONS_LIST_TITLE environment variable is missing.");
    }

    const items = await this.getAllItems<ISharePointPermissionSetActionItem>(listTitle, {
      select: [
        "Id",
        "PermissionSetId/Id",
        "PermissionSetId/PermissionSetCode",
        "PermissionSetId/Title",
        "PermissionActionId/Id",
        "PermissionActionId/ActionCode",
        "PermissionActionId/Title",
      ],
      expand: ["PermissionSetId", "PermissionActionId"],
      filter: `PermissionActionIdId eq ${permissionActionId}`,
    });

    return items.map((item) => this.mapItem(item));
  }

  public async syncMappingsForSet(
    permissionSetId: number,
    setCode: string,
    targetActionCodes: string[]
  ): Promise<void> {
    const uniqueTargetActionCodes = Array.from(new Set(targetActionCodes));
    const listTitle = ENV_TSS_PERMISSION_SET_ACTIONS_LIST_TITLE;
    const actionsListTitle = ENV_TSS_PERMISSION_ACTIONS_LIST_TITLE;
    if (!listTitle || !actionsListTitle) {
      throw new Error("Missing environment variable for permission set actions list or permission actions list.");
    }

    // 1. Fetch action catalog to map ActionCode -> Action Numeric Id
    const allActions = await this.getAllItems<ISharePointActionItem>(actionsListTitle, {
      select: ["Id", "ActionCode", "Title"],
    });
    const actionCodeToId = new Map<string, number>();
    allActions.forEach((a) => {
      const code = a.ActionCode || a.Title || "";
      if (code) actionCodeToId.set(code, a.Id);
    });

    // PRE-VALIDATION: Check that ALL targetActionCodes exist BEFORE doing any deletes or adds!
    const missingCodes = uniqueTargetActionCodes.filter((code) => !actionCodeToId.has(code));
    if (missingCodes.length > 0) {
      throw new Error(`Các mã hành động sau không tồn tại trong danh mục TSS_PermissionActions: ${missingCodes.join(", ")}`);
    }

    // 2. Fetch existing mappings
    const existingMappings = await this.getMappingsBySetId(permissionSetId);
    const existingActionCodeToMappingId = new Map<string, number>();
    existingMappings.forEach((m) => {
      if (m.actionCode) existingActionCodeToMappingId.set(m.actionCode, m.id);
    });

    const targetSet = new Set(uniqueTargetActionCodes);

    // 3. Delete items that were unchecked
    for (const [code, mappingId] of Array.from(existingActionCodeToMappingId.entries())) {
      if (!targetSet.has(code)) {
        await this.deleteItem(listTitle, mappingId);
      }
    }

    // 4. Add items that are newly checked
    for (const code of uniqueTargetActionCodes) {
      if (!existingActionCodeToMappingId.has(code)) {
        const actionNumericId = actionCodeToId.get(code)!;
        await this.addItem(listTitle, {
          Title: `${setCode} - ${code}`,
          PermissionSetIdId: permissionSetId,
          PermissionActionIdId: actionNumericId,
        });
      }
    }
  }

  public async deleteMappingsBySetId(permissionSetId: number): Promise<void> {
    const existingMappings = await this.getMappingsBySetId(permissionSetId);
    const listTitle = ENV_TSS_PERMISSION_SET_ACTIONS_LIST_TITLE;
    for (const mapping of existingMappings) {
      await this.deleteItem(listTitle, mapping.id);
    }
  }

  public async deleteMappingsByActionId(permissionActionId: number): Promise<void> {
    const existingMappings = await this.getMappingsByActionId(permissionActionId);
    const listTitle = ENV_TSS_PERMISSION_SET_ACTIONS_LIST_TITLE;
    for (const mapping of existingMappings) {
      await this.deleteItem(listTitle, mapping.id);
    }
  }

  private mapItem(item: ISharePointPermissionSetActionItem): IPermissionSetActionMapping {
    const setObj = typeof item.PermissionSetId === "object" ? item.PermissionSetId : null;
    const actObj = typeof item.PermissionActionId === "object" ? item.PermissionActionId : null;

    return {
      id: item.Id || 0,
      permissionSetId: setObj?.Id || 0,
      permissionSetCode: setObj?.PermissionSetCode || setObj?.Title || "",
      permissionActionId: actObj?.Id || 0,
      actionCode: actObj?.ActionCode || actObj?.Title || "",
    };
  }
}
