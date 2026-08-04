import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  ITicketCatalogGateway,
  ITicketPriorityOption,
  ITicketSeverityOption,
  ITicketTypeOption,
} from "../../contracts/ITicketDependencyGateways";

export class SharePointTicketCatalogGateway
  extends ListRepository
  implements ITicketCatalogGateway
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getCustomers(): Promise<
    readonly { id: number; code: string; name: string; isActive: boolean }[]
  > {
    try {
      const listTitle = ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers";
      const items = await this.getAllItems<any>(listTitle, {
        select: ["Id", "CustomerCode", "CustomerName", "Title", "Status", "IsActive"],
        orderBy: [{ field: "Title", ascending: true }],
      });
      return items.map((item) => ({
        id: typeof item.Id === "number" ? item.Id : 0,
        code: typeof item.CustomerCode === "string" ? item.CustomerCode : String(item.Id),
        name: typeof item.CustomerName === "string" && item.CustomerName.trim()
          ? item.CustomerName
          : item.Title || item.CustomerCode || `Khách hàng #${item.Id}`,
        isActive: item.IsActive !== false && item.Status !== "Ngưng hoạt động" && item.Status !== "Inactive",
      }));
    } catch {
      return [];
    }
  }

  public async getProjects(
    customerId: number,
  ): Promise<
    readonly { id: number; customerId: number; code: string; name: string; isActive: boolean }[]
  > {
    try {
      const listTitle = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
      const filter = customerId > 0 ? `CustomerId/Id eq ${customerId} or CustomerIdId eq ${customerId}` : undefined;
      const items = await this.getAllItems<any>(listTitle, {
        select: [
          "Id",
          "ProjectCode",
          "ProjectName",
          "CustomerId/Id",
          "CustomerIdId",
          "Status",
        ],
        expand: ["CustomerId"],
        filter,
        orderBy: [{ field: "ProjectCode", ascending: true }],
      });

      return items.map((item) => {
        const itemCustId = item.CustomerId?.Id ?? item.CustomerIdId ?? customerId;
        return {
          id: typeof item.Id === "number" ? item.Id : 0,
          customerId: typeof itemCustId === "number" ? itemCustId : customerId,
          code: typeof item.ProjectCode === "string" ? item.ProjectCode : String(item.Id),
          name: typeof item.ProjectName === "string" && item.ProjectName.trim()
            ? item.ProjectName
            : item.ProjectCode || `Dự án #${item.Id}`,
          isActive: item.Status === "Đang áp dụng" || item.Status === true,
        };
      });
    } catch {
      return [];
    }
  }

  public async getDevices(
    projectId: number,
  ): Promise<
    readonly { id: number; projectId: number; code: string; serialNumber: string; isActive: boolean }[]
  > {
    try {
      const listTitle = "TSS_Devices";
      const filter = projectId > 0 ? `ProjectId/Id eq ${projectId} or ProjectIdId eq ${projectId}` : undefined;
      const items = await this.getAllItems<any>(listTitle, {
        select: [
          "Id",
          "DeviceCode",
          "SerialNumber",
          "ProjectId/Id",
          "ProjectIdId",
          "Status",
          "IsActive",
        ],
        expand: ["ProjectId"],
        filter,
        orderBy: [{ field: "DeviceCode", ascending: true }],
      });

      return items.map((item) => {
        const itemProjId = item.ProjectId?.Id ?? item.ProjectIdId ?? projectId;
        return {
          id: typeof item.Id === "number" ? item.Id : 0,
          projectId: typeof itemProjId === "number" ? itemProjId : projectId,
          code: typeof item.DeviceCode === "string" ? item.DeviceCode : String(item.Id),
          serialNumber: typeof item.SerialNumber === "string" ? item.SerialNumber : "",
          isActive: item.IsActive !== false && item.Status !== "Ngưng sử dụng",
        };
      });
    } catch {
      return [];
    }
  }

  public async resolveDeviceBySerial(
    serialNumber: string,
  ): Promise<{ id: number; projectId: number; serialNumber: string } | undefined> {
    if (!serialNumber || !serialNumber.trim()) return undefined;
    try {
      const listTitle = "TSS_Devices";
      const sanitized = serialNumber.trim().replace(/'/g, "''");
      const items = await this.getAllItems<any>(listTitle, {
        select: ["Id", "SerialNumber", "ProjectId/Id", "ProjectIdId"],
        expand: ["ProjectId"],
        filter: `SerialNumber eq '${sanitized}'`,
      });

      if (items.length === 0) return undefined;
      const item = items[0];
      return {
        id: item.Id,
        projectId: item.ProjectId?.Id ?? item.ProjectIdId ?? 0,
        serialNumber: item.SerialNumber || serialNumber,
      };
    } catch {
      return undefined;
    }
  }

  public async getSeverities(): Promise<readonly ITicketSeverityOption[]> {
    try {
      const listTitle = ENV_TSS_SEVERITY_LIST_TITLE || "TSS_Severity";
      const items = await this.getAllItems<any>(listTitle, {
        select: ["Id", "SeverityCode", "SeverityName", "Level", "IsActive"],
        orderBy: [{ field: "Level", ascending: true }],
      });

      if (items.length > 0) {
        return items.map((item) => ({
          id: item.Id,
          code: item.SeverityCode || String(item.Id),
          level: item.Level || item.SeverityName || "Normal",
          isActive: item.IsActive !== false,
        }));
      }
    } catch {
      // fallback if list not initialized
    }

    return [
      { id: 1, code: "S1", level: "Critical", isActive: true },
      { id: 2, code: "S2", level: "Major", isActive: true },
      { id: 3, code: "S3", level: "Minor", isActive: true },
    ];
  }

  public async getPriorities(): Promise<readonly ITicketPriorityOption[]> {
    return [
      { code: "P1", name: "P1 - Khẩn cấp", sortOrder: 1, isActive: true },
      { code: "P2", name: "P2 - Cao", sortOrder: 2, isActive: true },
      { code: "P3", name: "P3 - Trung bình", sortOrder: 3, isActive: true },
      { code: "P4", name: "P4 - Thấp", sortOrder: 4, isActive: true },
    ];
  }

  public async getTicketTypes(): Promise<readonly ITicketTypeOption[]> {
    return [
      { code: "Incident", name: "Sự cố", sortOrder: 1, isActive: true },
      { code: "ServiceRequest", name: "Yêu cầu dịch vụ", sortOrder: 2, isActive: true },
      { code: "Maintenance", name: "Bảo trì", sortOrder: 3, isActive: true },
    ];
  }
}
