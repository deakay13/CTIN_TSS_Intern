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
import type {
  ISlaProjectOption,
  ISlaProjectServicePeriod,
} from "../models/ISlaProjectCatalog";
import {
  getProjectSlaEffectivePeriodIssue,
  isProjectSlaProjectExpired,
  PROJECT_OPEN_ENDED_DATE_KEY,
} from "../policies/ProjectSlaMappingEffectivePeriodPolicy";

type IMappingItem = Record<string, number | string | boolean | {
  Id: number;
  ProjectCode?: string;
  SeverityCode?: string;
  Level?: string;
} | undefined>;

type IProjectItem = Record<string, unknown> & {
  CustomerId?: {
    Id?: unknown;
    CustomerCode?: unknown;
    CustomerName?: unknown;
    Title?: unknown;
  };
  CustomerIdId?: unknown;
};

const OPEN_ENDED_EFFECTIVE_TO = `${PROJECT_OPEN_ENDED_DATE_KEY}T23:59:59Z`;
const PROJECT_OPTIONS_CACHE_TTL_MS = 60_000;

/** Uses verified lookup internal names from TSS_ProjectSLAMappings. */
export default class ProjectSlaMappingRepository
  extends ListRepository
  implements ISlaProjectMappingAdministrationRepository {
  private projectOptionsCache?: {
    expiresAt: number;
    value: readonly ISlaProjectOption[];
  };
  private projectOptionsRequest?: Promise<readonly ISlaProjectOption[]>;

  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async getAll(): Promise<readonly ISlaProjectSlaMapping[]> {
    const items = await this.getAllItems<IMappingItem>(this.listTitle(), {
      select: [
        "Id",
        "ProjectId/Id",
        "ProjectId/ProjectCode",
        "SeverityId/Id",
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
          priority: this.priority(item),
          effectiveFrom: this.effectiveFrom(item),
          effectiveTo: this.effectiveTo(item),
        });
      } catch (caught) {
        console.warn("[SLA_MAPPING_INVALID_ITEM]", JSON.stringify({
          id: item.Id,
          projectLookup: item.ProjectId,
          severityLookup: item.SeverityId,
          slaDefinitionLookup: item.SlaDefinitionId,
          error: caught instanceof Error
            ? {
              name: caught.name,
              message: caught.message,
              stack: caught.stack,
            }
            : String(caught),
        }));
      }
      return mappings;
    }, []);
  }

  public async save(
    mapping: ISlaProjectSlaMapping,
  ): Promise<ISlaProjectSlaMapping> {
    if (mapping.projectId <= 0 || mapping.slaDefinitionId <= 0) throw new Error("Dự án và SLA là bắt buộc.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mapping.effectiveFrom)) throw new Error("Ngày hiệu lực phải có định dạng YYYY-MM-DD.");
    if (mapping.effectiveTo && (!/^\d{4}-\d{2}-\d{2}$/.test(mapping.effectiveTo) || mapping.effectiveTo <= mapping.effectiveFrom)) throw new Error("Ngày hết hiệu lực phải sau ngày hiệu lực.");
    if (!Number.isInteger(mapping.priority) || mapping.priority <= 0) throw new Error("Priority must be a positive integer.");
    const projectServicePeriod = await this.getProjectServicePeriod(mapping.projectId);
    const periodIssue = getProjectSlaEffectivePeriodIssue(mapping, projectServicePeriod);
    if (periodIssue && !isProjectSlaProjectExpired(projectServicePeriod)) {
      throw new Error(periodIssue);
    }
    const severityId = await this.resolveSeverityId(mapping.severity);
    const duplicate = await this.getItems<IMappingItem>(this.listTitle(), {
      select: ["Id", "Priority", "EffectiveFrom", "EffectiveTo"],
      filter: `ProjectIdId eq ${mapping.projectId} and SeverityIdId eq ${severityId}`,
      top: 200,
    });
    const candidateTo = mapping.effectiveTo || PROJECT_OPEN_ENDED_DATE_KEY;
    if (duplicate.items.some((item) => {
      if (item.Id === mapping.id || Number(item.Priority) !== mapping.priority) return false;
      const existingFrom = this.dateOnly(item.EffectiveFrom, "EffectiveFrom");
      const existingTo = item.EffectiveTo
        ? this.dateOnly(item.EffectiveTo, "EffectiveTo")
        : PROJECT_OPEN_ENDED_DATE_KEY;
      return existingFrom < candidateTo && mapping.effectiveFrom < existingTo;
    })) {
      throw new Error("Khoảng hiệu lực bị chồng với mapping khác của cùng dự án và mức độ.");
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

  /**
   * Reads the optional MDM default SLA lookup on TSS_Projects. The resolver
   * uses it only after explicit Project + Severity mappings have been
   * exhausted, and only when the published definition's SeverityId matches
   * the Ticket SeverityId.
   */
  public async getProjectDefaultSlaDefinitionId(
    projectId: number,
  ): Promise<number | undefined> {
    if (!Number.isInteger(projectId) || projectId <= 0) {
      throw new Error("Project ID must be a positive integer.");
    }
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    const item = await this.getItemById<IMappingItem>(
      ENV_TSS_PROJECTS_LIST_TITLE,
      projectId,
      {
        select: ["Id", "SlaDefinitionId/Id"],
        expand: ["SlaDefinitionId"],
      },
    );
    return item ? this.lookupId(item.SlaDefinitionId) || undefined : undefined;
  }

  /** Reads the contract dates used by the Ticket SLA resolver. */
  public async getProjectServicePeriod(
    projectId: number,
  ): Promise<ISlaProjectServicePeriod | undefined> {
    if (!Number.isInteger(projectId) || projectId <= 0) {
      throw new Error("Project ID must be a positive integer.");
    }
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    const item = await this.getItemById<IMappingItem>(
      ENV_TSS_PROJECTS_LIST_TITLE,
      projectId,
      { select: ["Id", "ServiceStartDate", "ServiceEndDate"] },
    );
    if (!item) return undefined;
    return {
      serviceStartDate: this.optionalDateOnly(item.ServiceStartDate),
      serviceEndDate: this.optionalDateOnly(item.ServiceEndDate),
    };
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
  private lookupId(value: unknown): number {
    if (typeof value !== "object" || !value || !("Id" in value)) return 0;
    const id = Number((value as { Id?: unknown }).Id);
    return Number.isInteger(id) && id > 0 ? id : 0;
  }
  private lookupProjectCode(value: IMappingItem[string]): string | undefined {
    if (typeof value !== "object" || !value || typeof value.ProjectCode !== "string") return undefined;
    const code = value.ProjectCode.trim();
    return code || undefined;
  }
  private priority(item: IMappingItem): number {
    if (item.Priority === undefined || item.Priority === null || item.Priority === "") {
      // Existing mappings predate the Priority column. Keep them visible and
      // let the next administrator edit persist an explicit Priority value.
      return 100;
    }
    const priority = Number(item.Priority);
    if (!Number.isInteger(priority) || priority <= 0) {
      throw new Error("Project SLA mapping has invalid Priority.");
    }
    return priority;
  }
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
    const cached = this.projectOptionsCache;
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (this.projectOptionsRequest) return this.projectOptionsRequest;

    const request = this.loadProjectOptions();
    this.projectOptionsRequest = request;
    try {
      const value = await request;
      this.projectOptionsCache = {
        expiresAt: Date.now() + PROJECT_OPTIONS_CACHE_TTL_MS,
        value,
      };
      return value;
    } finally {
      if (this.projectOptionsRequest === request) this.projectOptionsRequest = undefined;
    }
  }

  private async loadProjectOptions(): Promise<readonly ISlaProjectOption[]> {
    const items = await this.getAllItems<IProjectItem>(
      ENV_TSS_PROJECTS_LIST_TITLE,
      {
        select: [
          "Id",
          "ProjectCode",
          "ProjectName",
          "CustomerId/Id",
          "CustomerId/CustomerCode",
          "CustomerId/CustomerName",
          "CustomerId/Title",
          "CustomerIdId",
          "ServiceStartDate",
          "ServiceEndDate",
        ],
        expand: ["CustomerId"],
        orderBy: [{ field: "ProjectCode", ascending: true }],
        top: 200,
      },
    );
    return items.reduce<ISlaProjectOption[]>((projects, item) => {
      const id = Number(item.Id);
      const code = typeof item.ProjectCode === "string" ? item.ProjectCode.trim() : "";
      const name = typeof item.ProjectName === "string" ? item.ProjectName.trim() : "";
      const customerId = Number(item.CustomerId?.Id ?? item.CustomerIdId);
      const customerCode = this.optionalText(item.CustomerId?.CustomerCode)
        || this.optionalText(item.CustomerId?.Title)
        || this.optionalText(item.CustomerId?.CustomerName);
      const customerName = this.optionalText(item.CustomerId?.CustomerName)
        || this.optionalText(item.CustomerId?.Title)
        || customerCode;
      // SLA mappings may be imported for historical or expired projects too.
      // Service dates control operational visibility, not whether a project
      // can be referenced by an SLA definition from the database import.
      if (!Number.isInteger(id) || id <= 0 || !code) return projects;
      projects.push({
        id,
        code,
        name: name || code,
        ...(Number.isInteger(customerId) && customerId > 0 ? { customerId } : {}),
        ...(customerCode ? { customerCode } : {}),
        ...(customerName ? { customerName } : {}),
        serviceStartDate: this.optionalDateOnly(item.ServiceStartDate),
        serviceEndDate: this.optionalDateOnly(item.ServiceEndDate),
      });
      return projects;
    }, []);
  }

  private optionalDateOnly(value: unknown): string | undefined {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
      ? value.slice(0, 10)
      : undefined;
  }

  private optionalText(value: unknown): string | undefined {
    if (typeof value !== "string") return undefined;
    const text = value.trim();
    return text || undefined;
  }
}
