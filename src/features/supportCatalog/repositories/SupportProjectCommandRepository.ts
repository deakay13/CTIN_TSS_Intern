import type ListRepository from "@core/repositories/ListRepository";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import type { ISupportProject } from "../models/ISupportProject";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";
import { SupportProjectLookupHelper } from "../helpers/SupportProjectLookupHelper";
import { ENV_TSS_PROJECTS_LIST_TITLE } from "@config/EnvConfig";

const PROJECT_TABLE_SELECT = [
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
];

const DIAGNOSTIC_FIELDS = [
  "code",
  "projectName",
  "customerName",
  "owningRegion",
  "customerServiceStartAt",
  "customerServiceEndAt",
  "slaPolicy",
  "supportTeam",
  "status",
  "isActive",
] as const;

const PAYLOAD_FIELD_BY_PROJECT_FIELD: Record<string, string> = {
  code: "ProjectCode",
  projectName: "ProjectName",
  customerName: "CustomerIdId",
  owningRegion: "Region",
  customerServiceStartAt: "ServiceStartDate",
  customerServiceEndAt: "ServiceEndDate",
  slaPolicy: "SlaDefinitionIdId",
  supportTeam: "SupportTeamIdId",
  status: "Status",
  isActive: "Status",
};

export class SupportProjectCommandRepository {
  public constructor(private readonly repo: ListRepository) {}

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  private toDiagnosticValue(value: any): any {
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map((item) => this.toDiagnosticValue(item));
    if (value && typeof value === "object") {
      const normalized: Record<string, any> = {};
      Object.keys(value).forEach((key) => {
        normalized[key] = this.toDiagnosticValue(value[key]);
      });
      return normalized;
    }
    return value;
  }

  private hasDiagnosticDifference(left: any, right: any): boolean {
    return JSON.stringify(this.toDiagnosticValue(left)) !== JSON.stringify(this.toDiagnosticValue(right));
  }

  private async logUpdateDiagnostics(
    id: number,
    draft: ISupportProjectDraft,
    payload: Record<string, any>,
    readBackRaw: any,
  ): Promise<any | undefined> {
    try {
      const fullProjectionRaw = await this.repo.getItemById<any>(
        this.getConfiguredListTitle(),
        id,
        {
          select: PROJECT_TABLE_SELECT,
          expand: ["CustomerId", "SlaDefinitionId", "SupportTeamId"],
        },
      );
      const readBackMapped = readBackRaw
        ? SupportProjectMapper.mapProject(readBackRaw)
        : undefined;
      const tableRow = fullProjectionRaw
        ? SupportProjectMapper.mapProject(fullProjectionRaw)
        : undefined;
      const mismatches = tableRow
        ? DIAGNOSTIC_FIELDS
          .filter((field) => this.hasDiagnosticDifference(readBackMapped?.[field], tableRow[field]))
          .map((field) => ({
            field,
            formValue: this.toDiagnosticValue(draft[field]),
            payloadValue: this.toDiagnosticValue(payload[PAYLOAD_FIELD_BY_PROJECT_FIELD[field]]),
            readBackValue: this.toDiagnosticValue(readBackMapped?.[field]),
            tableValue: this.toDiagnosticValue(tableRow[field]),
          }))
        : [];

      const diagnostics = {
        projectId: id,
        formDraft: this.toDiagnosticValue(draft),
        sharePointPayload: this.toDiagnosticValue(payload),
        readBackRaw: this.toDiagnosticValue(readBackRaw),
        readBackMapped: this.toDiagnosticValue(readBackMapped),
        fullProjectionRaw: this.toDiagnosticValue(fullProjectionRaw),
        tableRow: this.toDiagnosticValue(tableRow),
        mismatches,
      };

      console.info("[SupportProjectUpdateDiagnostics]", JSON.stringify(diagnostics, null, 2));
      return fullProjectionRaw;
    } catch (error) {
      console.warn("[SupportProjectUpdateDiagnostics] Failed to capture full projection", error);
      return undefined;
    }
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
    const readBackRaw = await this.repo.getItemById(this.getConfiguredListTitle(), id);
    const fullProjectionRaw = await this.logUpdateDiagnostics(id, draft, payload, readBackRaw);
    const resultRaw = fullProjectionRaw || readBackRaw;
    return resultRaw ? SupportProjectMapper.mapProject(resultRaw) : { id, ...draft };
  }
}
