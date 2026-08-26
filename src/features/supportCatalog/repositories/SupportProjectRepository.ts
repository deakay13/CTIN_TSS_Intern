import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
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
import { SupportProjectQueryBuilder } from "./SupportProjectQueryBuilder";

export default class SupportProjectRepository extends ListRepository {
  private commandRepo: SupportProjectCommandRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new SupportProjectCommandRepository(this);
  }

  public async getAll(): Promise<ISupportProject[]> {
    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(SupportProjectQueryBuilder.getConfiguredListTitle(), {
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
        items = await this.getAllItems<any>(SupportProjectQueryBuilder.getConfiguredListTitle(), {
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

  public async getTotalCount(): Promise<number> {
    const listTitle = SupportProjectQueryBuilder.getConfiguredListTitle().replace(/'/g, "''");
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')?$select=ItemCount`;
    const response = await this.context.spHttpClient.get(
      endpoint,
      SPHttpClient.configurations.v1,
      { headers: { Accept: "application/json;odata=nometadata" } },
    );
    if (!response.ok) {
      throw new Error(`Không thể tải tổng số dự án. Mã lỗi ${response.status}.`);
    }
    const data = await response.json();
    return data.ItemCount || 0;
  }

  public async getProjectMetrics(): Promise<{ 
    totalCount: number; 
    activeCount: number; 
    inactiveCount: number; 
    expiredCount: number; 
  }> {
    const listTitle = SupportProjectQueryBuilder.getConfiguredListTitle().replace(/'/g, "''");
    let totalCount = 0;
    try {
      const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')?$select=ItemCount`;
      const response = await this.context.spHttpClient.get(
        endpoint,
        SPHttpClient.configurations.v1,
        { headers: { Accept: "application/json;odata=nometadata" } }
      );
      if (response.ok) {
        const data = await response.json();
        totalCount = data.ItemCount || 0;
      }
    } catch {}

    let activeCount = 0, inactiveCount = 0, expiredCount = 0;
    try {
      const result = await this.getAllItems<any>(SupportProjectQueryBuilder.getConfiguredListTitle(), {
        select: ["Id", "ServiceStartDate", "ServiceEndDate", "CustomerWarning"],
        top: 4999
      });
      const now = Date.now();
      
      result.forEach((item) => {
        const warning = (item.CustomerWarning || "").toLowerCase();
        let isExpired = false;
        let isNotStarted = false;
        
        if (warning.includes("hết hạn") || warning.includes("expired")) {
          isExpired = true;
        } else if (warning.includes("ngưng áp dụng") || warning.includes("chưa bắt đầu") || warning.includes("inactive")) {
          isNotStarted = true;
        } else {
          if (item.ServiceEndDate) {
            const endAt = new Date(item.ServiceEndDate).getTime();
            if (!isNaN(endAt) && endAt < now) isExpired = true;
          }
          if (item.ServiceStartDate) {
            const startAt = new Date(item.ServiceStartDate).getTime();
            if (!isNaN(startAt) && startAt > now) isNotStarted = true;
          }
        }
        
        if (isExpired) expiredCount++;
        else if (isNotStarted) inactiveCount++;
        else activeCount++;
      });
    } catch {}

    return { totalCount, activeCount, inactiveCount, expiredCount };
  }

  public async getByCode(code: string): Promise<ISupportProject | undefined> {
    const normalized = code.trim();
    if (!normalized) return undefined;
    const result = await this.getItems<any>(SupportProjectQueryBuilder.getConfiguredListTitle(), {
      ...SupportProjectQueryBuilder.getProjectQueryOptions(),
      filter: `ProjectCode eq '${SupportProjectQueryBuilder.escapeODataLiteral(normalized)}'`,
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

    return this.getItems<any>(SupportProjectQueryBuilder.getConfiguredListTitle(), {
      ...SupportProjectQueryBuilder.getProjectQueryOptions(),
      filter: SupportProjectQueryBuilder.buildPageFilter(request, customerId),
      keyword: request.keyword,
      keywordFields: ["ProjectCode", "CustomerId/CustomerCode", "DeviceId/DeviceCode", "POId/POCode", "VendorId/VendorID"],
      top: pageSize,
    });
  }

  private async resolveCustomerId(customerCode?: string): Promise<number | undefined> {
    const normalized = customerCode?.trim();
    if (!normalized) return undefined;
    const customerItems = await this.getItems<{ Id?: unknown }>(
      ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers",
      SupportProjectQueryBuilder.getCustomerQueryOptions(normalized)
    );
    const id = Number(customerItems.items[0]?.Id);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  public async create(draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.create(draft);
  }

  public async update(id: number, draft: ISupportProjectDraft): Promise<ISupportProject> {
    return this.commandRepo.update(id, draft);
  }
}
