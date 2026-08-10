import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import { SupportProjectCommandRepository } from "./SupportProjectCommandRepository";

export default class SupportProjectRepository extends ListRepository {
  private commandRepo: SupportProjectCommandRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new SupportProjectCommandRepository(this);
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  public async getAll(): Promise<ISupportProject[]> {
    let slaDict: Record<string, string> = {};
    try {
      const slaItems = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, {
        select: ["Id", "Title", "SlaCode"],
      });
      if (slaItems && slaItems.length > 0) {
        slaItems.forEach((s) => {
          const name = s.Title || s.SlaCode || `SLA ${s.Id}`;
          if (s.Id) slaDict[String(s.Id)] = name;
        });
      }
    } catch {
      // ignore SLA lookup failure
    }

    let teamDict: Record<string, string> = {};
    try {
      const teamItems = await this.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams", {
        select: ["Id", "Title", "TeamCode", "TeamName"],
      });
      if (teamItems && teamItems.length > 0) {
        teamItems.forEach((t) => {
          const name = t.TeamName || t.Title || t.TeamCode || `Nhóm hỗ trợ #${t.Id}`;
          if (t.Id) teamDict[String(t.Id)] = name;
        });
      }
    } catch {
      // ignore Team lookup failure
    }

    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "Title",
          "ProjectCode",
          "ProjectName",
          "Region",
          "ServiceStartDate",
          "ServiceEndDate",
          "CustomerId/Id",
          "CustomerId/CustomerName",
          "CustomerId/CustomerCode",
          "SlaDefinitionId/Id",
          "SlaDefinitionId/Title",
          "SlaDefinitionId/SlaCode",
          "SupportTeamId/Id",
          "SupportTeamId/TeamName",
          "SupportTeamId/TeamCode",
          "Status",
        ],
        expand: ["CustomerId", "SlaDefinitionId", "SupportTeamId"],
        orderBy: [{ field: "ProjectCode", ascending: true }],
      });
    } catch (err) {
      console.warn("[SupportProjectRepository] Failed to fetch projects with full select. Retrying without orderBy.", err);
      try {
        items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
          select: [
            "Id",
            "Title",
            "ProjectCode",
            "ProjectName",
            "Region",
            "ServiceStartDate",
            "ServiceEndDate",
            "CustomerId/Id",
            "CustomerId/CustomerName",
            "CustomerIdId",
            "SlaDefinitionId/Id",
            "SlaDefinitionId/Title",
            "SlaDefinitionIdId",
            "SupportTeamId/Id",
            "SupportTeamId/TeamName",
            "SupportTeamIdId",
            "Status",
          ],
          expand: ["CustomerId", "SlaDefinitionId", "SupportTeamId"],
        });
      } catch (err2) {
        console.warn("[SupportProjectRepository] Fallback also failed.", err2);
      }
    }

    return items.map((item) => SupportProjectMapper.mapProject(item, slaDict, teamDict));
  }

  public async getRegionChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Region");
      return choices && choices.length > 0 ? choices : ["Bắc", "Trung", "Nam", "Toàn Quốc"];
    } catch {
      return ["Bắc", "Trung", "Nam", "Toàn Quốc"];
    }
  }

  public async getStatusChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Status");
      return choices && choices.length > 0 ? choices : ["Active", "Inactive", "Draft", "Expired"];
    } catch {
      return ["Active", "Inactive", "Draft", "Expired"];
    }
  }

  public async getById(id: number): Promise<ISupportProject | undefined> {
    const all = await this.getAll();
    return all.find((p) => p.id === id);
  }

  public async create(draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.create(draft);
  }

  public async update(id: number, draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.update(id, draft);
  }
}
