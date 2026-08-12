import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import {
  TICKET_SEVERITIES,
  type TicketSeverity,
} from "@features/supportCore";

import type { ISlaProjectMappingAdministrationRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";

type IMappingItem = Record<string, number | string | boolean | {
  Id: number;
  ProjectCode?: string;
  SeverityCode?: string;
  Level?: string;
} | undefined>;

const OPEN_ENDED_EFFECTIVE_TO = "9999-12-31T23:59:59Z";

/** Uses verified lookup internal names from TSS_ProjectSLAMappings. */
export default class ProjectSlaMappingRepository
  extends ListRepository
  implements ISlaProjectMappingAdministrationRepository {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async getAll(): Promise<readonly ISlaProjectSlaMapping[]> {
    const items = await this.getAllItems<IMappingItem>(this.listTitle(), {
      select: [
        "Id",
        "ProjectId/Id",
        "ProjectId/ProjectCode",
        "SeverityId/SeverityCode",
        "SeverityId/Level",
        "SlaDefinitionId/Id",
        "Priority",
        "EffectiveFrom",
        "EffectiveTo",
        "Created",
      ],
      expand: ["ProjectId", "SeverityId", "SlaDefinitionId"],
      top: 200,
    });
    return items.reduce<ISlaProjectSlaMapping[]>((mappings, item) => {
      try {
        mappings.push({
          id: Number(item.Id),
          projectId: this.lookupId(item.ProjectId),
          projectCode: this.lookupProjectCode(item.ProjectId),
          severityId: this.lookupId(item.SeverityId),
          severity: this.severity(item.SeverityId),
          slaDefinitionId: this.lookupId(item.SlaDefinitionId),
          priority: this.positiveNumber(item.Priority, "Priority", 100),
          effectiveFrom: this.effectiveFrom(item),
          effectiveTo: this.effectiveTo(item),
          isDefault: false,
        });
      } catch (caught) {

      }
      return mappings;
    }, []);
  }

  public async save(
    mapping: ISlaProjectSlaMapping,
  ): Promise<ISlaProjectSlaMapping> {
    if (mapping.projectId <= 0 || mapping.slaDefinitionId <= 0 || mapping.priority <= 0) throw new Error("Dự án, SLA và độ ưu tiên là bắt buộc.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mapping.effectiveFrom)) throw new Error("Ngày hiệu lực phải có định dạng YYYY-MM-DD.");
    if (mapping.effectiveTo && (!/^\d{4}-\d{2}-\d{2}$/.test(mapping.effectiveTo) || mapping.effectiveTo <= mapping.effectiveFrom)) throw new Error("Ngày hết hiệu lực phải sau ngày hiệu lực.");
    const severityId = await this.resolveSeverityId(mapping.severity);
    const duplicate = await this.getItems<{ Id?: number }>(this.listTitle(), {
      select: ["Id"],
      filter: `ProjectIdId eq ${mapping.projectId} and SeverityIdId eq ${severityId} and SlaDefinitionIdId eq ${mapping.slaDefinitionId} and Priority eq ${mapping.priority} and EffectiveFrom eq datetime'${mapping.effectiveFrom}T00:00:00Z'`,
      top: 2,
    });
    if (duplicate.items.some((item) => item.Id !== mapping.id)) {
      throw new Error("Đã tồn tại ánh xạ SLA giống nhau cho dự án và mức độ này.");
    }
    const values = {
      ProjectIdId: await this.resolveProjectId(mapping.projectId),
      SeverityIdId: severityId,
      SlaDefinitionIdId: mapping.slaDefinitionId,
      Priority: mapping.priority,
      EffectiveFrom: mapping.effectiveFrom,
      EffectiveTo: mapping.effectiveTo || OPEN_ENDED_EFFECTIVE_TO,
    };
    const persisted = { ...mapping, severityId };
    if (mapping.id > 0) {
      await this.updateItem(this.listTitle(), mapping.id, values);
      return persisted;
    }
    const created = await this.addItem<{ Id?: number }>(
      this.listTitle(),
      values,
    );
    if (!created.Id) {
      throw new Error("SharePoint did not return the SLA mapping ID.");
    }
    return { ...persisted, id: created.Id };
  }

  public async getProjectDefaultSlaDefinitionId(
    projectId: number,
  ): Promise<number | undefined> {
    const project = await this.getItemById<IMappingItem>(
      ENV_TSS_PROJECTS_LIST_TITLE,
      projectId,
      {
        select: ["Id", "SlaDefinitionId/Id"],
        expand: ["SlaDefinitionId"],
      },
    );
    const definitionId = project ? this.lookupId(project.SlaDefinitionId) : 0;
    return definitionId > 0 ? definitionId : undefined;
  }

  private listTitle(): string { if (!ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE) throw new Error("TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE is not configured."); return ENV_TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE; }
  private async resolveProjectId(projectId: number): Promise<number> {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    const project = await this.getItemById<Record<string, number>>(
      ENV_TSS_PROJECTS_LIST_TITLE,
      projectId,
      { select: ["Id"] },
    );
    if (!project || project.Id !== projectId) {
      throw new Error(`Project #${projectId} could not be resolved.`);
    }
    return projectId;
  }
  private async resolveSeverityId(level: string): Promise<number> { if (!ENV_TSS_SEVERITY_LIST_TITLE) throw new Error("TSS_SEVERITY_LIST_TITLE is not configured."); const result = await this.getItems<Record<string, number | string>>(ENV_TSS_SEVERITY_LIST_TITLE, { select: ["Id", "Level"], filter: `Level eq '${level.replace(/'/g, "''")}'`, top: 2 }); if (result.items.length !== 1 || typeof result.items[0].Id !== "number") throw new Error("Severity lookup could not be resolved."); return result.items[0].Id; }
  private lookupId(value: IMappingItem[string]): number { return typeof value === "object" && value && "Id" in value ? Number(value.Id) : 0; }
  private lookupProjectCode(value: IMappingItem[string]): string | undefined {
    if (typeof value !== "object" || !value || typeof value.ProjectCode !== "string") return undefined;
    const code = value.ProjectCode.trim();
    return code || undefined;
  }
  private positiveNumber(value: IMappingItem[string], field: string, defaultValue?: number): number { const parsed = typeof value === "number" ? value : Number(value); if (!Number.isFinite(parsed) || parsed <= 0) { if (defaultValue !== undefined) return defaultValue; throw new Error(`Project SLA mapping field '${field}' is invalid.`); } return parsed; }
  private effectiveFrom(item: IMappingItem): string {
    return this.dateOnly(item.EffectiveFrom || item.Created, "EffectiveFrom");
  }
  private effectiveTo(item: IMappingItem): string | undefined {
    return item.EffectiveTo ? this.dateOnly(item.EffectiveTo, "EffectiveTo") : undefined;
  }
  private dateOnly(value: IMappingItem[string], field: string): string { if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value)) throw new Error(`Project SLA mapping field '${field}' is invalid.`); return value.slice(0, 10); }
  private severity(value: IMappingItem[string]): TicketSeverity {
    const level = typeof value === "object" && value && "Level" in value
      ? value.Level
      : undefined;
    if (
      typeof level === "string" &&
      TICKET_SEVERITIES.indexOf(level as TicketSeverity) >= 0
    ) {
      return level as TicketSeverity;
    }
    throw new Error("Project SLA mapping has invalid SeverityId lookup.");
  }

  /** Read-only project catalog used by the SLA mapping form. */
  public async getProjectOptions(): Promise<readonly ISlaProjectOption[]> {
    const items = await this.getAllItems<Record<string, number | string | boolean | undefined>>(
      ENV_TSS_PROJECTS_LIST_TITLE,
      {
        select: ["Id", "ProjectCode", "ProjectName", "Status"],
        orderBy: [{ field: "ProjectCode", ascending: true }],
        top: 200,
      },
    );
    return items.reduce<ISlaProjectOption[]>((projects, item) => {
      const id = Number(item.Id);
      const code = typeof item.ProjectCode === "string" ? item.ProjectCode.trim() : "";
      const name = typeof item.ProjectName === "string" ? item.ProjectName.trim() : "";
      const isActive = item.Status === true || item.Status === "Đang áp dụng" || item.Status === "Active";
      if (!Number.isInteger(id) || id <= 0 || !code || !isActive) return projects;
      projects.push({ id, code, name: name || code });
      return projects;
    }, []);
  }
}
