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
import { PROJECT_SLA_MAPPING_FIELDS } from "../config/supportSlaSharePointSchema";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";

type IMappingItem = Record<string, number | string | boolean | { Id: number; SeverityCode?: string; Level?: string } | undefined>;

/** Uses verified lookup internal names from TSS_ProjectSLAMappings. */
export default class ProjectSlaMappingRepository
extends ListRepository
implements ISlaProjectMappingAdministrationRepository {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async getAll(): Promise<readonly ISlaProjectSlaMapping[]> {
    const fields = PROJECT_SLA_MAPPING_FIELDS;
    const items = await this.getAllItems<IMappingItem>(this.listTitle(), { select: ["Id", `${fields.projectLookup}/Id`, `${fields.severityLookup}/SeverityCode`, `${fields.severityLookup}/Level`, `${fields.slaDefinitionLookup}/Id`, fields.priority, fields.effectiveFrom, fields.effectiveTo], expand: [fields.projectLookup, fields.severityLookup, fields.slaDefinitionLookup], top: 200 });
    return items.map((item) => ({
      id: Number(item.Id), projectId: this.lookupId(item[fields.projectLookup]), severity: this.severity(item[fields.severityLookup]),
      slaDefinitionId: this.lookupId(item[fields.slaDefinitionLookup]), priority: Number(item[fields.priority]) || 100,
      effectiveFrom: String(item[fields.effectiveFrom] || "1970-01-01"),
      effectiveTo: item[fields.effectiveTo] ? String(item[fields.effectiveTo]) : undefined, isDefault: false,
    }));
  }

  public async save(
    mapping: ISlaProjectSlaMapping,
  ): Promise<ISlaProjectSlaMapping> {
    if (mapping.projectId <= 0 || mapping.slaDefinitionId <= 0 || mapping.priority <= 0) throw new Error("Project, SLA definition and priority are required.");
    const values = {
      [`${PROJECT_SLA_MAPPING_FIELDS.projectLookup}Id`]: await this.resolveProjectId(mapping.projectId),
      [`${PROJECT_SLA_MAPPING_FIELDS.severityLookup}Id`]: await this.resolveSeverityId(mapping.severity),
      [`${PROJECT_SLA_MAPPING_FIELDS.slaDefinitionLookup}Id`]: mapping.slaDefinitionId,
      [PROJECT_SLA_MAPPING_FIELDS.priority]: mapping.priority,
      [PROJECT_SLA_MAPPING_FIELDS.effectiveFrom]: mapping.effectiveFrom,
      [PROJECT_SLA_MAPPING_FIELDS.effectiveTo]: mapping.effectiveTo,
    };
    if (mapping.id > 0) {
      await this.updateItem(this.listTitle(), mapping.id, values);
      return { ...mapping };
    }
    const created = await this.addItem<{ Id?: number }>(
      this.listTitle(),
      values,
    );
    if (!created.Id) {
      throw new Error("SharePoint did not return the SLA mapping ID.");
    }
    return { ...mapping, id: created.Id };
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
