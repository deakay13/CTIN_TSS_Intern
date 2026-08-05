import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKETS_LIST_TITLE,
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
  implements ITicketCatalogGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getCustomers(): Promise<
    readonly { id: number; code: string; name: string; isActive: boolean }[]
  > {
    const listTitle = ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers";
    const items = await this.getAllItems<any>(listTitle);

    return items.map((item) => ({
      id: typeof item.Id === "number" ? item.Id : 0,
      code: typeof item.CustomerCode === "string" ? item.CustomerCode : (item.Title || String(item.Id)),
      name: typeof item.CustomerName === "string" && item.CustomerName.trim()
        ? item.CustomerName
        : item.Title || item.CustomerCode || `Khách hàng #${item.Id}`,
      isActive: item.IsActive !== false && item.Status !== "Ngưng hoạt động" && item.Status !== "Inactive",
    }));
  }

  public async getProjects(
    customerId: number,
  ): Promise<
    readonly { id: number; customerId: number; code: string; name: string; isActive: boolean }[]
  > {
    const listTitle = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
    const items = await this.getAllItems<any>(listTitle);

    return items
      .filter((item) => {
        if (!customerId || customerId <= 0) return true;
        const itemCustId = item.CustomerId?.Id ?? item.CustomerIdId;
        return !itemCustId || Number(itemCustId) === Number(customerId);
      })
      .map((item) => {
        const itemCustId = item.CustomerId?.Id ?? item.CustomerIdId ?? customerId;
        return {
          id: typeof item.Id === "number" ? item.Id : 0,
          customerId: typeof itemCustId === "number" ? itemCustId : customerId,
          code: typeof item.ProjectCode === "string" ? item.ProjectCode : String(item.Id),
          name: typeof item.ProjectName === "string" && item.ProjectName.trim()
            ? item.ProjectName
            : item.ProjectCode || `Dự án #${item.Id}`,
          isActive: item.Status === "Đang áp dụng" || item.Status === true || item.Status !== "Ngưng áp dụng",
        };
      });
  }

  public async getDevices(
    projectId: number,
  ): Promise<
    readonly { id: number; projectId: number; code: string; serialNumber: string; isActive: boolean }[]
  > {
    const listTitle = ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices";
    const items = await this.getAllItems<any>(listTitle);

    return items
      .filter((item) => {
        if (!projectId || projectId <= 0) return true;
        const itemProjId = item.ProjectId?.Id ?? item.ProjectIdId;
        return !itemProjId || Number(itemProjId) === Number(projectId);
      })
      .map((item) => {
        const itemProjId = item.ProjectId?.Id ?? item.ProjectIdId ?? projectId;
        const rawSerial =
          typeof item.SerialNumberNormalized === "string" && item.SerialNumberNormalized.trim()
            ? item.SerialNumberNormalized.trim()
            : typeof item.SerialNumber === "string"
              ? item.SerialNumber.trim()
              : "";
        return {
          id: typeof item.Id === "number" ? item.Id : 0,
          projectId: typeof itemProjId === "number" ? itemProjId : projectId,
          code: typeof item.DeviceCode === "string" ? item.DeviceCode : String(item.Id),
          serialNumber: rawSerial,
          isActive: item.IsActive !== false && item.Status !== "Ngưng sử dụng",
        };
      });
  }

  public async resolveDeviceBySerial(
    serialNumber: string,
  ): Promise<{ id: number; projectId: number; serialNumber: string } | undefined> {
    if (!serialNumber || !serialNumber.trim()) return undefined;
    const listTitle = ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices";
    const sanitized = serialNumber.trim().replace(/'/g, "''");
    const items = await this.getAllItems<any>(listTitle, {
      filter: `SerialNumberNormalized eq '${sanitized}' or SerialNumber eq '${sanitized}'`,
    });

    if (items.length === 0) return undefined;
    const item = items[0];
    const resolvedSerial = item.SerialNumberNormalized || item.SerialNumber || serialNumber;
    return {
      id: item.Id,
      projectId: item.ProjectId?.Id ?? item.ProjectIdId ?? 0,
      serialNumber: resolvedSerial,
    };
  }

  public async getSeverities(): Promise<readonly ITicketSeverityOption[]> {
    const listTitle = ENV_TSS_SEVERITY_LIST_TITLE || "TSS_Severity";
    const items = await this.getAllItems<any>(listTitle);

    return items.map((item) => ({
      id: typeof item.Id === "number" ? item.Id : 0,
      code: typeof item.SeverityCode === "string" ? item.SeverityCode : (item.Title || String(item.Id)),
      level: item.Level || item.SeverityName || item.Title || `Mức ${item.Id}`,
      isActive: item.IsActive !== false && item.Status !== "Inactive",
    }));
  }

  public async getPriorities(): Promise<readonly ITicketPriorityOption[]> {
    const listTitle = ENV_TSS_TICKETS_LIST_TITLE || "TSS_Tickets";
    const choices = await this.getFieldChoices(listTitle, "Priority");
    return choices.map((choice, idx) => ({
      code: choice,
      name: choice,
      sortOrder: idx + 1,
      isActive: true,
    }));
  }

  public async getTicketTypes(): Promise<readonly ITicketTypeOption[]> {
    const listTitle = ENV_TSS_TICKETS_LIST_TITLE || "TSS_Tickets";
    const choices = await this.getFieldChoices(listTitle, "TicketType");
    return choices.map((choice, idx) => ({
      code: choice,
      name: choice,
      sortOrder: idx + 1,
      isActive: true,
    }));
  }

  public async getSupportTeams(): Promise<readonly { value: string; label: string }[]> {
    const listTitle = ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams";
    const items = await this.getAllItems<any>(listTitle);
    return items
      .filter((item) => item.Status === "Active" || item.Status === "Hoạt động" || item.IsActive !== false)
      .map((item) => {
        const code = item.TeamCode || item.Title || String(item.Id);
        const name = item.TeamName || item.Title || code;
        return {
          value: String(code),
          label: `${name} (${code})`,
        };
      });
  }
}


