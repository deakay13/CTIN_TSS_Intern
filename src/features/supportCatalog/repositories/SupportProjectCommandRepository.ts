import type ListRepository from "@core/repositories/ListRepository";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import type { ISupportProject } from "../models/ISupportProject";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import { SupportProjectLookupHelper } from "../helpers/SupportProjectLookupHelper";
import { ENV_TSS_PROJECTS_LIST_TITLE } from "@config/EnvConfig";

export class SupportProjectCommandRepository {
  public constructor(private readonly repo: ListRepository) {}

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  public async create(draft: ISupportProjectDraft): Promise<ISupportProject> {
    const payload: Record<string, any> = {
      Title: draft.code || draft.projectName,
      ProjectCode: draft.code,
      ProjectName: draft.projectName || draft.code,
      Region: SupportProjectMapper.formatRegionForSharePoint(draft.owningRegion),
      ServiceStartDate: draft.customerServiceStartAt.toISOString(),
      ServiceEndDate: draft.customerServiceEndAt.toISOString(),
      Status: (draft as any).status || (draft.isActive !== false ? "Active" : "Inactive"),
    };

    const customerId = await SupportProjectLookupHelper.resolveCustomerId(this.repo, draft.customerName);
    if (customerId) {
      payload.CustomerIdId = customerId;
    } else if (draft.customerName) {
      throw new Error(`Khách hàng "${draft.customerName}" chưa có trên danh sách TSS_Customers của SharePoint.`);
    }

    if (draft.slaPolicy) {
      const slaId = await SupportProjectLookupHelper.resolveSlaId(this.repo, draft.slaPolicy);
      if (slaId) {
        payload.SlaDefinitionIdId = slaId;
      } else {
        throw new Error(`Gói SLA "${draft.slaPolicy}" chưa có trên danh sách TSS_SLADefinitions của SharePoint.`);
      }
    }

    if (draft.supportTeam) {
      const teamId = await SupportProjectLookupHelper.resolveTeamId(this.repo, draft.supportTeam);
      if (teamId) {
        payload.SupportTeamIdId = teamId;
      } else {
        throw new Error(`Đội hỗ trợ "${draft.supportTeam}" chưa có trên danh sách TSS_SupportTeams của SharePoint.`);
      }
    }

    const created = await this.repo.addItem<any>(this.getConfiguredListTitle(), payload);
    const fullProject = await this.repo.getItemById(this.getConfiguredListTitle(), created.Id);
    return fullProject ? SupportProjectMapper.mapProject(fullProject) : SupportProjectMapper.mapProject(created);
  }

  public async update(id: number, draft: ISupportProjectDraft): Promise<ISupportProject> {
    const payload: Record<string, any> = {
      Title: draft.code || draft.projectName,
      ProjectCode: draft.code,
      ProjectName: draft.projectName || draft.code,
      Region: SupportProjectMapper.formatRegionForSharePoint(draft.owningRegion),
      ServiceStartDate: draft.customerServiceStartAt.toISOString(),
      ServiceEndDate: draft.customerServiceEndAt.toISOString(),
      Status: (draft as any).status || (draft.isActive !== false ? "Active" : "Inactive"),
    };

    const customerId = await SupportProjectLookupHelper.resolveCustomerId(this.repo, draft.customerName);
    if (customerId) {
      payload.CustomerIdId = customerId;
    } else if (draft.customerName) {
      throw new Error(`Khách hàng "${draft.customerName}" chưa có trên danh sách TSS_Customers của SharePoint.`);
    }

    if (draft.slaPolicy) {
      const slaId = await SupportProjectLookupHelper.resolveSlaId(this.repo, draft.slaPolicy);
      if (slaId) {
        payload.SlaDefinitionIdId = slaId;
      } else {
        throw new Error(`Gói SLA "${draft.slaPolicy}" chưa có trên danh sách TSS_SLADefinitions của SharePoint.`);
      }
    }

    if (draft.supportTeam) {
      const teamId = await SupportProjectLookupHelper.resolveTeamId(this.repo, draft.supportTeam);
      if (teamId) {
        payload.SupportTeamIdId = teamId;
      } else {
        throw new Error(`Đội hỗ trợ "${draft.supportTeam}" chưa có trên danh sách TSS_SupportTeams của SharePoint.`);
      }
    }

    await this.repo.updateItem(this.getConfiguredListTitle(), id, payload);
    const updated = await this.repo.getItemById(this.getConfiguredListTitle(), id);
    return updated ? SupportProjectMapper.mapProject(updated) : { id, ...draft };
  }
}
