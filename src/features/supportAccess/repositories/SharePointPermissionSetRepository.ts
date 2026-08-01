import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_PERMISSION_SETS_LIST_TITLE,
  ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  PERMISSION_SET_FIELDS,
  PERMISSION_SET_SELECT_FIELDS,
} from "../config/rbacSharePointSchema";
import { PermissionSet } from "../domain/models";
import { IPermissionSetRepository } from "./interfaces/IPermissionSetRepository";
import { SharePointPermissionSetActionRepository } from "./SharePointPermissionSetActionRepository";

interface ISharePointPermissionSetListItem {
  Id?: number;
  Title?: string;
  PermissionSetCode?: string;
  Description?: string;
}

interface ISharePointAssignmentListItem {
  Id?: number;
  PermissionSetId?: { Id?: number; Title?: string; PermissionSetCode?: string } | number | null;
}

export class SharePointPermissionSetRepository
  extends ListRepository
  implements IPermissionSetRepository
{
  private readonly junctionRepo: SharePointPermissionSetActionRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.junctionRepo = new SharePointPermissionSetActionRepository(context);
  }

  public async getPermissionSets(): Promise<PermissionSet[]> {
    const listTitle = ENV_TSS_PERMISSION_SETS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_SETS_LIST_TITLE environment variable is missing.");
    }

    const items = await this.getAllItems<ISharePointPermissionSetListItem>(listTitle, {
      select: [...PERMISSION_SET_SELECT_FIELDS],
    });

    const sets = items.map((item) => this.mapItem(item));
    const setIds = sets.map((s) => Number(s.id)).filter((id): id is number => typeof id === "number" && id > 0);

    if (setIds.length > 0) {
      const mappingMap = await this.junctionRepo.getMappingsBySetIds(setIds);
      sets.forEach((set) => {
        if (set.id) {
          set.actionCodes = mappingMap.get(Number(set.id)) || [];
        }
      });
    }

    return sets;
  }

  public async getPermissionSetByCode(code: string): Promise<PermissionSet | null> {
    const listTitle = ENV_TSS_PERMISSION_SETS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_SETS_LIST_TITLE environment variable is missing.");
    }

    const escapedCode = code.replace(/'/g, "''");
    const items = await this.getAllItems<ISharePointPermissionSetListItem>(listTitle, {
      select: [...PERMISSION_SET_SELECT_FIELDS],
      filter: `${PERMISSION_SET_FIELDS.permissionSetCode} eq '${escapedCode}' or ${PERMISSION_SET_FIELDS.title} eq '${escapedCode}'`,
      top: 1,
    });

    if (!items.length) return null;

    const set = this.mapItem(items[0]);
    if (set.id) {
      const mappings = await this.junctionRepo.getMappingsBySetId(Number(set.id));
      set.actionCodes = mappings.map((m) => m.actionCode).filter(Boolean);
    }

    return set;
  }

  public async createPermissionSet(set: {
    permissionSetCode: string;
    title: string;
    description?: string;
    actionCodes?: string[];
  }): Promise<PermissionSet> {
    const listTitle = ENV_TSS_PERMISSION_SETS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_SETS_LIST_TITLE environment variable is missing.");
    }

    const payload = {
      Title: set.title,
      PermissionSetCode: set.permissionSetCode,
      Description: set.description || "",
    };

    const createdItem = await this.addItem<ISharePointPermissionSetListItem>(listTitle, payload);
    const createdSet = this.mapItem(createdItem);

    if (createdSet.id && set.actionCodes && set.actionCodes.length > 0) {
      try {
        await this.junctionRepo.syncMappingsForSet(
          Number(createdSet.id),
          createdSet.permissionSetCode,
          set.actionCodes
        );
        createdSet.actionCodes = set.actionCodes;
      } catch (syncError: any) {
        // Rollback: Delete any created mappings AND the created PermissionSet
        let rollbackError: any = null;
        try {
          await this.junctionRepo.deleteMappingsBySetId(Number(createdSet.id));
          await this.deleteItem(listTitle, Number(createdSet.id));
        } catch (rbErr: any) {
          rollbackError = rbErr;
        }

        if (rollbackError) {
          throw new Error(
            `Lỗi đồng bộ mã hành động: ${syncError?.message || syncError}. ` +
            `Đồng thời quá trình dọn dẹp rollback cũng thất bại: ${rollbackError?.message || rollbackError}`
          );
        }
        throw syncError;
      }
    }

    return createdSet;
  }

  public async updatePermissionSet(
    code: string,
    set: {
      title?: string;
      description?: string;
      actionCodes?: string[];
    }
  ): Promise<PermissionSet> {
    const existing = await this.getPermissionSetByCode(code);
    if (!existing || !existing.id) {
      throw new Error(`Không tìm thấy Tập quyền với mã "${code}" trên SharePoint`);
    }

    const listTitle = ENV_TSS_PERMISSION_SETS_LIST_TITLE;
    const payload: Partial<ISharePointPermissionSetListItem> = {};
    if (set.title !== undefined) payload.Title = set.title;
    if (set.description !== undefined) payload.Description = set.description;

    if (Object.keys(payload).length > 0) {
      await this.updateItem(listTitle, Number(existing.id), payload);
    }

    let finalActionCodes = existing.actionCodes;
    if (set.actionCodes !== undefined) {
      await this.junctionRepo.syncMappingsForSet(
        Number(existing.id),
        existing.permissionSetCode,
        set.actionCodes
      );
      finalActionCodes = set.actionCodes;
    }

    return {
      ...existing,
      title: set.title !== undefined ? set.title : existing.title,
      description: set.description !== undefined ? set.description : existing.description,
      actionCodes: finalActionCodes,
    };
  }

  public async deletePermissionSet(code: string): Promise<void> {
    const existing = await this.getPermissionSetByCode(code);
    if (!existing || !existing.id) {
      return;
    }

    // Check if any TSS_PermissionAssignments reference this PermissionSet (active or inactive)
    const assignmentListTitle = ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE;
    if (!assignmentListTitle) {
      throw new Error("TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE environment variable is missing.");
    }

    const setId = Number(existing.id);
    const assignments = await this.getAllItems<ISharePointAssignmentListItem>(assignmentListTitle, {
      select: ["Id", "PermissionSetId/Id"],
      expand: ["PermissionSetId"],
      filter: `PermissionSetIdId eq ${setId}`,
      top: 1,
    });

    if (assignments.length > 0) {
      throw new Error(`Không thể xóa Tập quyền "${code}" vì đang được phân quyền cho người dùng/nhóm. Vui lòng gỡ phân quyền trước khi xóa.`);
    }

    // Cascading delete junction rows first
    await this.junctionRepo.deleteMappingsBySetId(Number(existing.id));

    const listTitle = ENV_TSS_PERMISSION_SETS_LIST_TITLE;
    await this.deleteItem(listTitle, Number(existing.id));
  }

  private mapItem(item: ISharePointPermissionSetListItem): PermissionSet {
    return {
      id: item.Id || 0,
      permissionSetCode: item.PermissionSetCode || item.Title || "",
      title: item.Title || item.PermissionSetCode || "",
      description: item.Description || "",
      actionCodes: [],
    };
  }
}
