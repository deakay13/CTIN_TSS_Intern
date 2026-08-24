import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ISupportProject } from "../models/ISupportProject";
import type {
  IProjectListPage,
  IProjectListPageRequest,
  ISupportProjectDraft,
} from "../models/ISupportCatalogManagement";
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
    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "Title",
          "ProjectCode",
          "ProjectName",
          "ServiceStartDate",
          "ServiceEndDate",
          "SupStartDate",
          "SupEndDate",
          "CustomerWarning",
          "VendorWarning",
          "CustomerId/Id",
          "CustomerId/CustomerCode",
          "DeviceId/Id",
          "DeviceId/DeviceCode",
          "POId/Id",
          "POId/POCode",
          "VendorId/VendorID",
          "SlaDefinitionId/Id",
          "SlaDefinitionId/Title",
          "SlaDefinitionId/SlaCode",
        ],
        expand: ["CustomerId", "DeviceId", "POId", "VendorId", "SlaDefinitionId"],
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
            "ServiceStartDate",
            "ServiceEndDate",
            "SupStartDate",
            "SupEndDate",
            "CustomerWarning",
            "VendorWarning",
            "CustomerId/Id",
            "CustomerId/CustomerCode",
            "DeviceId/Id",
            "DeviceId/DeviceCode",
            "POId/Id",
            "POId/Title",
            "VendorId/VendorID",
            "SlaDefinitionId/Id",
            "SlaDefinitionId/Title",
            "SlaDefinitionId/SlaCode",
          ],
          expand: ["CustomerId", "DeviceId", "POId", "VendorId", "SlaDefinitionId"],
        });
      } catch (err2) {
        console.warn("[SupportProjectRepository] Fallback also failed.", err2);
        throw err2;
      }
    }

    return items.map((item) => SupportProjectMapper.mapProject(item));
  }

  public async getPage(request: IProjectListPageRequest): Promise<IProjectListPage> {
    const pageSize = Math.min(Math.max(Math.floor(request.pageSize) || 10, 1), 100);
    const result = request.nextLink
      ? await this.getItemsByUrl<any>(request.nextLink)
      : await this.getFirstPage(request, pageSize);

    return {
      items: result.items.map((item) => SupportProjectMapper.mapProject(item)),
      nextLink: result.nextLink,
    };
  }

  public async getByCode(code: string): Promise<ISupportProject | undefined> {
    const normalized = code.trim();
    if (!normalized) return undefined;
    const result = await this.getItems<any>(this.getConfiguredListTitle(), {
      ...this.getProjectQueryOptions(),
      filter: `ProjectCode eq '${this.escapeODataLiteral(normalized)}'`,
      top: 1,
    });
    return result.items[0] ? SupportProjectMapper.mapProject(result.items[0]) : undefined;
  }

  public async getById(id: number): Promise<ISupportProject | undefined> {
    const all = await this.getAll();
    return all.find((p) => p.id === id);
  }

  private async getFirstPage(request: IProjectListPageRequest, pageSize: number) {
    const customerId = await this.resolveCustomerId(request.customerCode);
    if (request.customerCode?.trim() && !customerId) {
      return { items: [] as any[] };
    }

    return this.getItems<any>(this.getConfiguredListTitle(), {
      ...this.getProjectQueryOptions(),
      filter: this.buildPageFilter(request, customerId),
      keyword: request.keyword,
      // ProjectName is a SharePoint Note (multi-line text) field in the live
      // TSS_Projects list. SharePoint rejects substringof() filters on Note
      // fields with HTTP 400, which previously broke the project screen as
      // soon as a keyword was present (including while opening Edit).
      // Keep server-side filtering to fields that support OData filtering.
      // ProjectName remains selected and is still filtered client-side by the
      // view model for records returned by this page.
      keywordFields: ["ProjectCode", "CustomerId/CustomerCode", "DeviceId/DeviceCode", "POId/POCode", "VendorId/VendorID"],
      top: pageSize,
    });
  }

  private getProjectQueryOptions() {
    return {
      select: [
        "Id",
        "Title",
        "ProjectCode",
        "ProjectName",
        "Region",
        "ServiceStartDate",
        "ServiceEndDate",
        "SupStartDate",
        "SupEndDate",
        "CustomerWarning",
        "VendorWarning",
        "CustomerId/Id",
        "CustomerId/CustomerCode",
        "CustomerId/CustomerName",
        "DeviceId/Id",
        "DeviceId/DeviceCode",
        "POId/Id",
        "POId/POCode",
        "VendorId/Id",
        "VendorId/VendorID",
        "SlaDefinitionId/Id",
        "SlaDefinitionId/Title",
        "SlaDefinitionId/SlaCode",
      ],
      expand: ["CustomerId", "DeviceId", "POId", "VendorId", "SlaDefinitionId"],
      orderBy: [{ field: "ProjectCode", ascending: true }],
    };
  }

  private async resolveCustomerId(customerCode?: string): Promise<number | undefined> {
    const normalized = customerCode?.trim();
    if (!normalized) return undefined;
    const customerItems = await this.getItems<{ Id?: unknown }>(ENV_TSS_CUSTOMERS_LIST_TITLE, {
      select: ["Id"],
      filter: `CustomerCode eq '${this.escapeODataLiteral(normalized)}'`,
      top: 1,
    });
    const id = Number(customerItems.items[0]?.Id);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private buildPageFilter(request: IProjectListPageRequest, customerId?: number): string | undefined {
    const filters: string[] = [];
    if (customerId) filters.push(`CustomerIdId eq ${customerId}`);
    if (request.projectId && request.projectId > 0) filters.push(`Id eq ${request.projectId}`);
    if (request.region?.trim()) filters.push(`Region eq '${this.escapeODataLiteral(request.region.trim())}'`);
    if (request.serviceStartFrom) filters.push(`ServiceStartDate ge datetime'${this.toODataDateTime(request.serviceStartFrom)}'`);
    if (request.serviceStartTo) filters.push(`ServiceStartDate le datetime'${this.toODataDateTime(request.serviceStartTo, true)}'`);

    const now = new Date().toISOString();
    if (request.status === "active") {
      filters.push(`ServiceStartDate le datetime'${now}'`);
      filters.push(`ServiceEndDate ge datetime'${now}'`);
    } else if (request.status === "inactive") {
      filters.push(`ServiceStartDate gt datetime'${now}'`);
    } else if (request.status === "expired") {
      filters.push(`ServiceEndDate lt datetime'${now}'`);
    }
    return filters.length > 0 ? filters.join(" and ") : undefined;
  }

  private toODataDateTime(value: string, endOfDay = false): string {
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const date = dateOnly
      ? new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3]),
      )
      : new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error("Ngày lọc Dự án không hợp lệ.");
    if (endOfDay) date.setHours(23, 59, 59, 999);
    return date.toISOString();
  }

  private escapeODataLiteral(value: string): string {
    return value.replace(/'/g, "''");
  }

  public async create(draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.create(draft);
  }

  public async update(id: number, draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.update(id, draft);
  }
}
