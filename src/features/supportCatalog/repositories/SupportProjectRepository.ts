import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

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
import { CustomerServiceWarningPolicy } from "../policies/CustomerServiceWarningPolicy";
import { SupportProjectCommandRepository } from "./SupportProjectCommandRepository";
import { SupportProjectQueryBuilder } from "./SupportProjectQueryBuilder";
import { SupportProjectConcurrencyError } from "../errors/SupportProjectConcurrencyError";

export default class SupportProjectRepository extends ListRepository {
  private commandRepo: SupportProjectCommandRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new SupportProjectCommandRepository(
      this,
      (listTitle, id, payload, etag) => this.updateWithEtag(listTitle, id, payload, etag),
    );
  }

  public async getAll(): Promise<ISupportProject[]> {
    let items: any[] = [];
    const queryOptions = SupportProjectQueryBuilder.getProjectQueryOptions();
    try {
      items = await this.getAllItems<any>(
        SupportProjectQueryBuilder.getConfiguredListTitle(),
        queryOptions,
      );
    } catch (err) {
      console.warn("[SupportProjectRepository] Failed to fetch projects with full select. Retrying without orderBy.", err);
      try {
        items = await this.getAllItems<any>(
          SupportProjectQueryBuilder.getConfiguredListTitle(),
          { select: queryOptions.select, expand: queryOptions.expand },
        );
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
    const items = await this.getAllItems<{ Id?: unknown }>(
      SupportProjectQueryBuilder.getConfiguredListTitle(),
      { select: ["Id"], top: 4999 },
    );
    return items.length;
  }

  public async getProjectMetrics(): Promise<{ 
    totalCount: number; 
    activeCount: number; 
    inactiveCount: number; 
    expiredCount: number; 
  }> {
    let activeCount = 0, inactiveCount = 0, expiredCount = 0;
    const result = await this.getAllItems<any>(SupportProjectQueryBuilder.getConfiguredListTitle(), {
      select: ["Id", "ServiceStartDate", "ServiceEndDate", "CustomerWarning", "IsActive"],
      top: 4999,
    });
    const now = new Date();
    const today = CustomerServiceWarningPolicy.getTodayStart(now);

    result.forEach((item) => {
      const startAt = this.parseDate(item.ServiceStartDate);
      const endAt = this.parseDate(item.ServiceEndDate);
      const calculatedWarning = CustomerServiceWarningPolicy.calculate(endAt, now);
      const rawWarning = typeof item.CustomerWarning === "string"
        ? item.CustomerWarning.trim().toLocaleLowerCase("vi-VN")
        : "";
      const isExpired = endAt
        ? calculatedWarning === "EXPIRED"
        : rawWarning.includes("hết hạn") || rawWarning.includes("expired");
      const isNotStarted = !isExpired && (
        Boolean(startAt && startAt > today)
        || rawWarning.includes("ngưng áp dụng")
        || rawWarning.includes("chưa bắt đầu")
        || rawWarning.includes("inactive")
      );

      if (isExpired) expiredCount++;
      else if (item.IsActive === false || isNotStarted) inactiveCount++;
      else activeCount++;
    });

    return { totalCount: result.length, activeCount, inactiveCount, expiredCount };
  }

  private parseDate(value: unknown): Date | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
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
    if (!Number.isInteger(id) || id <= 0) return undefined;
    const queryOptions = SupportProjectQueryBuilder.getProjectQueryOptions();
    const item = await this.getItemById<any>(
      SupportProjectQueryBuilder.getConfiguredListTitle(),
      id,
      { select: queryOptions.select, expand: queryOptions.expand },
    );
    return item ? SupportProjectMapper.mapProject(item) : undefined;
  }

  public async hasActiveForCustomer(customerId: number): Promise<boolean> {
    if (!Number.isInteger(customerId) || customerId <= 0) {
      throw new Error("Khách hàng cần kiểm tra Dự án không hợp lệ.");
    }
    const todayEnd = CustomerServiceWarningPolicy.getTodayEnd(new Date()).toISOString();
    const result = await this.getItems<{ Id?: unknown }>(SupportProjectQueryBuilder.getConfiguredListTitle(), {
      select: ["Id"],
      filter: `CustomerIdId eq ${customerId} and IsActive eq 1 and ServiceEndDate gt datetime'${todayEnd}'`,
      top: 1,
    });
    return result.items.length > 0;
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
      keywordFields: ["ProjectCode", "ProjectName"],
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

  private async updateWithEtag(
    listTitle: string,
    id: number,
    payload: Record<string, any>,
    etag: string,
  ): Promise<void> {
    const entityTypeName = await this.ensureListItemEntityType(listTitle);
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(listTitle, id),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": etag,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({ __metadata: { type: entityTypeName }, ...payload }),
      },
    );
    if (response.status === 412) {
      throw new SupportProjectConcurrencyError();
    }
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Không thể cập nhật Dự án #${id}. Mã lỗi ${response.status}. ${errorText}`);
    }
  }
}
