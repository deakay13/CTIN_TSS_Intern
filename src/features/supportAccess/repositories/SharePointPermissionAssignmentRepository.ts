import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  PERMISSION_ASSIGNMENT_EXPAND_FIELDS,
  PERMISSION_ASSIGNMENT_SELECT_FIELDS,
} from "../config/rbacSharePointSchema";
import { PermissionAssignment, PrincipalType } from "../domain/models";
import { IPermissionAssignmentRepository } from "./interfaces/IPermissionAssignmentRepository";

interface ISharePointPermissionAssignmentListItem {
  Id?: number;
  Title?: string;
  PrincipalKey?: string;
  PrincipalType?: string;
  PermissionSetId?: number | { Id?: number; Title?: string; PermissionSetCode?: string } | null;
  DataScopeJson?: string;
  IsActive?: boolean;
}

const HTML_RICH_TEXT_WRAPPER_PATTERN = /^<div\b[^>]*>([\s\S]*)<\/div>$/i;

const decodeHtmlEntities = (value: string): string => value
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&#x([0-9a-f]+);/gi, (_, hexadecimal: string) => String.fromCharCode(parseInt(hexadecimal, 16)))
  .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCharCode(parseInt(decimal, 10)));

export class SharePointPermissionAssignmentRepository
  extends ListRepository
  implements IPermissionAssignmentRepository
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAllAssignments(): Promise<PermissionAssignment[]> {
    const listTitle = ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE environment variable is missing.");
    }

    const items = await this.getAllItems<ISharePointPermissionAssignmentListItem>(listTitle, {
      select: [...PERMISSION_ASSIGNMENT_SELECT_FIELDS],
      expand: [...PERMISSION_ASSIGNMENT_EXPAND_FIELDS],
    });

    return items.map((item) => this.mapItem(item));
  }

  public async getAssignmentsByPrincipals(principalKeys: string[]): Promise<PermissionAssignment[]> {
    const normalizedKeys = Array.from(new Set(
      principalKeys.map((key) => key.trim().toLowerCase()).filter(Boolean)
    ));
    if (normalizedKeys.length === 0) return [];

    const principalFilter = normalizedKeys
      .map((key) => `PrincipalKey eq '${this.escapeODataString(key)}'`)
      .join(' or ');
    return this.getActiveAssignmentsByFilter(`IsActive eq 1 and (${principalFilter})`);
  }

  public async getPreviewAssignments(principalKeys: string[]): Promise<{
    knownPrincipalAssignments: PermissionAssignment[];
    activeM365Assignments: PermissionAssignment[];
  }> {
    const [knownPrincipalAssignments, activeM365Assignments] = await Promise.all([
      this.getAssignmentsByPrincipals(principalKeys),
      this.getActiveAssignmentsByFilter("IsActive eq 1 and PrincipalType eq 'M365Group'"),
    ]);
    return { knownPrincipalAssignments, activeM365Assignments };
  }

  public async createAssignment(
    assignment: Omit<PermissionAssignment, 'id'>
  ): Promise<PermissionAssignment> {
    const listTitle = ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE environment variable is missing.");
    }

    const payload: Record<string, unknown> = {
      Title: assignment.principalKey,
      PrincipalKey: assignment.principalKey,
      PrincipalType: assignment.principalType,
      DataScopeJson: assignment.dataScopeJson,
      IsActive: assignment.isActive,
    };

    if (assignment.permissionSetId) {
      const numericId = typeof assignment.permissionSetId === "string"
        ? parseInt(assignment.permissionSetId, 10)
        : assignment.permissionSetId;
      if (!isNaN(numericId) && numericId > 0) {
        payload.PermissionSetIdId = numericId;
      }
    }

    const created = await this.addItem<ISharePointPermissionAssignmentListItem>(listTitle, payload);
    const mapped = this.mapItem(created);

    // Mặc định SP POST không expand lookup field, do đó PermissionSetCode có thể rỗng.
    // Gán lại từ đối số đầu vào để UI hiển thị đúng sau khi tạo mà không cần reload trang.
    if (!mapped.permissionSetCode && assignment.permissionSetCode) {
      mapped.permissionSetCode = assignment.permissionSetCode;
    }
    if (!mapped.permissionSetId && assignment.permissionSetId) {
      mapped.permissionSetId = assignment.permissionSetId;
    }

    return mapped;
  }

  public async updateAssignment(
    id: number | string,
    updates: Partial<PermissionAssignment>
  ): Promise<PermissionAssignment> {
    const listTitle = ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE environment variable is missing.");
    }

    const numericId = typeof id === "string" ? parseInt(id, 10) : id;
    const payload: Record<string, unknown> = {};

    if (updates.permissionSetId !== undefined) {
      const setId = typeof updates.permissionSetId === "string"
        ? parseInt(updates.permissionSetId, 10)
        : updates.permissionSetId;
      if (!isNaN(setId) && setId > 0) {
        payload.PermissionSetIdId = setId;
      }
    }
    if (updates.dataScopeJson !== undefined) {
      payload.DataScopeJson = updates.dataScopeJson;
    }
    if (updates.isActive !== undefined) {
      payload.IsActive = updates.isActive;
    }

    console.log(
      `[PERMISSION_ASSIGNMENT_DEBUG] SharePointPermissionAssignmentRepository.updateAssignment START:`,
      JSON.stringify({ numericId, updates, payload }, null, 2)
    );

    try {
      await this.updateItem(listTitle, numericId, payload);
      const updated = await this.getItemById<ISharePointPermissionAssignmentListItem>(
        listTitle,
        numericId,
        {
          select: [...PERMISSION_ASSIGNMENT_SELECT_FIELDS],
          expand: [...PERMISSION_ASSIGNMENT_EXPAND_FIELDS],
        }
      );
      if (!updated) {
        throw new Error(`Không thể tìm thấy bản ghi ${numericId} sau khi cập nhật.`);
      }
      const mapped = this.mapItem(updated);
      
      // Fix lookup fallback on update
      if (!mapped.permissionSetCode && updates.permissionSetCode) {
        mapped.permissionSetCode = updates.permissionSetCode;
      }
      if (!mapped.permissionSetId && updates.permissionSetId) {
        mapped.permissionSetId = updates.permissionSetId;
      }

      console.log(
        `[PERMISSION_ASSIGNMENT_DEBUG] SharePointPermissionAssignmentRepository.updateAssignment SUCCESS:`,
        JSON.stringify({ numericId, mapped }, null, 2)
      );
      return mapped;
    } catch (err: any) {
      console.error(
        `[PERMISSION_ASSIGNMENT_DEBUG] SharePointPermissionAssignmentRepository.updateAssignment EXCEPTION:`,
        JSON.stringify(
          {
            numericId,
            payload,
            errorMessage: err?.message,
            errorStack: err?.stack,
          },
          null,
          2
        ),
        err
      );
      throw err;
    }
  }

  public async deactivateAssignment(id: number | string): Promise<void> {
    const listTitle = ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE environment variable is missing.");
    }

    const numericId = typeof id === "string" ? parseInt(id, 10) : id;
    await this.updateItem(listTitle, numericId, { IsActive: false });
  }

  private mapItem(item: ISharePointPermissionAssignmentListItem): PermissionAssignment {
    const dataScopeJson = this.normalizeDataScopeJson(item);
    const lookupObj = item.PermissionSetId;
    let setId: number | string = 0;
    let setCode = "";

    if (typeof lookupObj === "object" && lookupObj !== null) {
      setId = lookupObj.Id || 0;
      setCode = lookupObj.PermissionSetCode || lookupObj.Title || "";
    } else if (typeof lookupObj === "number") {
      setId = lookupObj;
    }

    return {
      id: item.Id || 0,
      principalKey: item.PrincipalKey || item.Title || "",
      principalType: (item.PrincipalType as PrincipalType) || 'User',
      permissionSetId: setId,
      permissionSetCode: setCode,
      dataScopeJson,
      isActive: item.IsActive === true,
    };
  }

  private async getActiveAssignmentsByFilter(filter: string): Promise<PermissionAssignment[]> {
    const listTitle = ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE;
    if (!listTitle) {
      throw new Error("TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE environment variable is missing.");
    }

    const items = await this.getAllItems<ISharePointPermissionAssignmentListItem>(listTitle, {
      filter,
      select: [...PERMISSION_ASSIGNMENT_SELECT_FIELDS],
      expand: [...PERMISSION_ASSIGNMENT_EXPAND_FIELDS],
      top: 200,
    });
    return items.map((item) => this.mapItem(item)).filter((assignment) => assignment.isActive);
  }

  private escapeODataString(value: string): string {
    return value.replace(/'/g, "''");
  }

  private normalizeDataScopeJson(item: ISharePointPermissionAssignmentListItem): string {
    const rawValue = item.DataScopeJson || '{}';
    if (typeof rawValue !== 'string') {
      return '{}';
    }

    const trimmedValue = rawValue.trim();
    const looksLikeHtml = trimmedValue.startsWith('<');
    const containsHtmlEntities = /&(?:quot|#\d+|amp|lt|gt);/i.test(trimmedValue);
    if (!looksLikeHtml && !containsHtmlEntities) {
      return rawValue;
    }

    console.warn(JSON.stringify({
      event: 'ADM_DATA_SCOPE_JSON_SOURCE_DIAGNOSTIC',
      source: 'SharePointPermissionAssignmentRepository.mapItem',
      origin: 'SharePoint list field',
      listTitle: ENV_TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE,
      assignmentId: item.Id || null,
      field: 'DataScopeJson',
      inputLength: rawValue.length,
      looksLikeHtml,
      containsHtmlEntities,
      rawPreview: rawValue.slice(0, 500),
    }, null, 2));

    const richTextMatch = trimmedValue.match(HTML_RICH_TEXT_WRAPPER_PATTERN);
    if (!richTextMatch) {
      return rawValue;
    }

    const decodedValue = decodeHtmlEntities(richTextMatch[1]).trim();
    try {
      JSON.parse(decodedValue);
      console.info(JSON.stringify({
        event: 'ADM_DATA_SCOPE_JSON_NORMALIZED',
        source: 'SharePointPermissionAssignmentRepository.mapItem',
        origin: 'SharePoint Rich Text field',
        assignmentId: item.Id || null,
        field: 'DataScopeJson',
      }, null, 2));
      return decodedValue;
    } catch {
      return rawValue;
    }
  }
}
