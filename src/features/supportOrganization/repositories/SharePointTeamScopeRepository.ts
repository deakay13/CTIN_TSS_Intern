import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { ITeamScope } from "../domain/models/TeamScope";
import { ITeamScopeRepository } from "./ITeamScopeRepository";
import {
  TEAM_SCOPE_FIELDS,
  TEAM_SCOPE_SELECT_FIELDS,
  TEAM_SCOPE_EXPAND_FIELDS,
} from "../config/supportOrganizationSharePointSchema";

type SharePointListItem = Record<string, unknown>;

export class SharePointTeamScopeRepository
  extends ListRepository
  implements ITeamScopeRepository
{
  public constructor(
    context: WebPartContext,
    private readonly scopesListTitle: string = "TSS_TeamScopes"
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getActiveTeamScopes(): Promise<ITeamScope[]> {
    const items = await this.getAllItems<SharePointListItem>(this.scopesListTitle, {
      select: [...TEAM_SCOPE_SELECT_FIELDS],
      expand: [...TEAM_SCOPE_EXPAND_FIELDS],
    });
    return items
      .filter((item) => Boolean(item[TEAM_SCOPE_FIELDS.isActive]))
      .map((item) => this.mapScope(item));
  }

  public async getScopesByTeamId(teamId: string): Promise<ITeamScope[]> {
    const items = await this.getAllItems<SharePointListItem>(this.scopesListTitle, {
      select: [...TEAM_SCOPE_SELECT_FIELDS],
      expand: [...TEAM_SCOPE_EXPAND_FIELDS],
    });
    return items
      .map((item) => this.mapScope(item))
      .filter((scope) => scope.teamId === teamId);
  }

  public async addScope(scope: Omit<ITeamScope, "id"> | ITeamScope): Promise<ITeamScope> {
    const parsedTeamId = Number(scope.teamId);
    const payload: Record<string, unknown> = {
      [TEAM_SCOPE_FIELDS.scopeType]: scope.scopeType,
      [TEAM_SCOPE_FIELDS.scopeValueKey]: scope.scopeValueKey || "",
      [TEAM_SCOPE_FIELDS.priority]: scope.priority || 1,
      [TEAM_SCOPE_FIELDS.isActive]: Boolean(scope.isActive),
    };
    if (!isNaN(parsedTeamId) && parsedTeamId > 0) {
      payload.TeamIdId = parsedTeamId;
    } else if (scope.teamId) {
      payload.TeamIdId = Number(scope.teamId) || scope.teamId;
    }

    console.log(
      "[TSS_SCOPE_ADD_PAYLOAD]",
      JSON.stringify(
        {
          listTitle: this.scopesListTitle,
          scopeInput: scope,
          payload,
          parsedTeamId,
          timestamp: new Date().toISOString(),
        },
        null,
        2
      )
    );

    const created = await this.addItem<SharePointListItem>(this.scopesListTitle, payload);
    const mapped = this.mapScope(created);
    if ("teamCode" in scope && scope.teamCode) {
      mapped.teamCode = scope.teamCode;
    }
    return mapped;
  }

  public async updateScope(id: string, scope: Partial<ITeamScope>): Promise<ITeamScope> {
    const payload: Record<string, unknown> = {};
    if (scope.teamId !== undefined) {
      const parsedTeamId = Number(scope.teamId);
      if (!isNaN(parsedTeamId)) {
        payload.TeamIdId = parsedTeamId;
      } else {
        payload.TeamId = scope.teamId;
      }
    }
    if (scope.scopeType !== undefined) payload[TEAM_SCOPE_FIELDS.scopeType] = scope.scopeType;
    if (scope.scopeValueKey !== undefined) payload[TEAM_SCOPE_FIELDS.scopeValueKey] = scope.scopeValueKey;
    if (scope.priority !== undefined) payload[TEAM_SCOPE_FIELDS.priority] = scope.priority;
    if (scope.isActive !== undefined) payload[TEAM_SCOPE_FIELDS.isActive] = Boolean(scope.isActive);

    await this.updateItem(this.scopesListTitle, Number(id), payload);
    const updated = await this.getScopeById(id);
    if (!updated) throw new Error(`Không tìm thấy Team Scope id=${id} sau khi cập nhật.`);
    return updated;
  }

  public async deleteScope(id: string): Promise<boolean> {
    await this.deleteItem(this.scopesListTitle, Number(id));
    return true;
  }

  private async getScopeById(id: string): Promise<ITeamScope | null> {
    try {
      const item = await this.getItemById<SharePointListItem>(this.scopesListTitle, Number(id), {
        select: [...TEAM_SCOPE_SELECT_FIELDS],
        expand: [...TEAM_SCOPE_EXPAND_FIELDS],
      });
      return item ? this.mapScope(item) : null;
    } catch {
      return null;
    }
  }

  private extractLookupId(raw: unknown): string {
    if (raw && typeof raw === "object" && "Id" in raw) {
      return String((raw as { Id: unknown }).Id);
    }
    return String(raw || "");
  }

  private mapScope(item: SharePointListItem): ITeamScope {
    const isActive = Boolean(item[TEAM_SCOPE_FIELDS.isActive]);
    const rawTeamId = item[TEAM_SCOPE_FIELDS.teamId] || item.TeamIdId;
    const teamIdStr = this.extractLookupId(rawTeamId);

    let teamCodeStr = teamIdStr;
    let teamNameStr: string | undefined = undefined;

    if (rawTeamId && typeof rawTeamId === "object") {
      const rawObj = rawTeamId as any;
      teamCodeStr = rawObj.TeamCode || rawObj.Title || teamIdStr;
      teamNameStr = rawObj.TeamName || undefined;
    }

    return {
      id: String(item[TEAM_SCOPE_FIELDS.id]),
      teamId: teamIdStr,
      teamCode: teamCodeStr,
      teamName: teamNameStr,
      scopeType: (item[TEAM_SCOPE_FIELDS.scopeType] as any) || "Customer",
      scopeValueKey: String(item[TEAM_SCOPE_FIELDS.scopeValueKey] || ""),
      priority: Number(item[TEAM_SCOPE_FIELDS.priority] || 1),
      isActive,
      modifiedDate: item.Modified ? String(item.Modified) : new Date().toISOString(),
    };
  }
}

export default SharePointTeamScopeRepository;
