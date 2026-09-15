import { ENV_TSS_PROJECTS_LIST_TITLE, ENV_TSS_CUSTOMERS_LIST_TITLE } from "@config/EnvConfig";
import type { IProjectListPageRequest } from "../models/ISupportCatalogManagement";
import { CustomerServiceWarningPolicy } from "../policies/CustomerServiceWarningPolicy";
import { SupportProjectMapper } from "../helpers/SupportProjectMapper";

export class SupportProjectQueryBuilder {
  public static getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  public static getProjectQueryOptions() {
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
        "IsActive",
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

  public static buildPageFilter(
    request: IProjectListPageRequest,
    customerId?: number,
    now: Date = new Date(),
  ): string | undefined {
    const filters: string[] = [];
    if (customerId) filters.push(`CustomerIdId eq ${customerId}`);
    if (request.projectId && request.projectId > 0) filters.push(`Id eq ${request.projectId}`);
    const sharePointRegion = SupportProjectMapper.formatRegionForSharePoint(request.region);
    if (sharePointRegion) filters.push(`Region eq '${this.escapeODataLiteral(sharePointRegion)}'`);
    if (request.serviceStartFrom) filters.push(`ServiceStartDate ge datetime'${this.toODataDateTime(request.serviceStartFrom)}'`);
    if (request.serviceStartTo) filters.push(`ServiceStartDate le datetime'${this.toODataDateTime(request.serviceStartTo, true)}'`);

    const todayEnd = CustomerServiceWarningPolicy.getTodayEnd(now).toISOString();
    if (request.status === "active") {
      filters.push(`(IsActive eq 1 and ServiceStartDate le datetime'${todayEnd}' and ServiceEndDate gt datetime'${todayEnd}')`);
    } else if (request.status === "inactive") {
      filters.push(`((IsActive eq 0 and ServiceEndDate gt datetime'${todayEnd}') or (IsActive eq 1 and ServiceStartDate gt datetime'${todayEnd}' and ServiceEndDate gt datetime'${todayEnd}'))`);
    } else if (request.status === "expired") {
      filters.push(`ServiceEndDate le datetime'${todayEnd}'`);
    }
    return filters.length > 0 ? filters.join(" and ") : undefined;
  }

  public static toODataDateTime(value: string, endOfDay = false): string {
    const isDMY = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    let date: Date;

    if (isDMY) {
      date = new Date(Number(isDMY[3]), Number(isDMY[2]) - 1, Number(isDMY[1]));
    } else if (dateOnly) {
      date = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    } else {
      date = new Date(value);
    }

    if (Number.isNaN(date.getTime())) throw new Error("Ngày lọc Dự án không hợp lệ.");
    if (endOfDay) date.setHours(23, 59, 59, 999);
    return date.toISOString();
  }

  public static escapeODataLiteral(value: string): string {
    return value.replace(/'/g, "''");
  }

  public static getCustomerQueryOptions(customerCode: string) {
    return {
      select: ["Id"],
      filter: `CustomerCode eq '${this.escapeODataLiteral(customerCode)}'`,
      top: 1,
    };
  }
}
