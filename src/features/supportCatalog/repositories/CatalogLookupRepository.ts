import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

export default class CatalogLookupRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getVendorOptions(): Promise<{ value: string; label: string; id: number; vendorName?: string; vendorCode?: string }[]> {
    try {
      let items: any[] = [];
      try {
        items = await this.getAllItems<any>("TSS_Vendor");
      } catch {
        items = await this.getAllItems<any>("TSS_Vendors");
      }
      if (items && items.length > 0) {
        return items
          .filter((item) => item.IsActive !== false && item.IsActive !== "Inactive" && item.IsActive !== "Ngưng áp dụng")
          .map((item) => {
            const vName = item.VendorName || item.VendorID || item.VendorCode || String(item.Id);
            const vCode = item.VendorID || item.VendorCode || item.VendorName;
            return {
              value: vName,
              label: vCode && vCode !== vName ? `${vName} (${vCode})` : vName,
              id: item.Id,
              vendorName: item.VendorName || vName,
              vendorCode: vCode,
            };
          });
      }
    } catch {
      // ignore
    }
    return [];
  }

  public async getTicketOptions(): Promise<{ value: string; label: string; id: number; ticketCode: string }[]> {
    try {
      const listTitle = ENV_TSS_TICKETS_LIST_TITLE || "TSS_Tickets";
      const items = await this.getAllItems<any>(listTitle);
      if (items && items.length > 0) {
        return items.map((item) => {
          const code = item.TicketCode || item.TicketNumber || item.Title || (typeof item.Id === "number" ? `TSS-${item.Id}` : "");
          const summary = item.Summary ? ` - ${item.Summary}` : "";
          return {
            value: String(item.Id),
            label: code ? `${code}${summary}` : `Ticket #${item.Id}`,
            id: typeof item.Id === "number" ? item.Id : 0,
            ticketCode: code || (typeof item.Id === "number" ? String(item.Id) : ""),
          };
        });
      }
    } catch {
      // ignore
    }
    return [];
  }

  public async getSlaOptions(): Promise<{ value: string; label: string }[]> {
    try {
      const items = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, {
        select: ["Id", "Title", "SlaCode", "Status"],
        orderBy: [{ field: "Title", ascending: true }],
      });
      if (items && items.length > 0) {
        return items
          .filter((item) => item.Title || item.SlaCode)
          .filter((item) => {
            const status = String(item.Status || "").toLowerCase();
            return status.includes("published") || status.includes("ban hành") || status.includes("active") || status.includes("áp dụng");
          })
          .map((item) => {
            const name = item.Title || item.SlaCode;
            return {
              value: name,
              label: item.SlaCode && item.SlaCode !== name ? `${name} (${item.SlaCode})` : name,
            };
          });
      }
    } catch (error) {
      console.error("[TSS SLA Fetch Error JSON]:", JSON.stringify({ error: String(error), listTitle: ENV_TSS_SLA_DEFINITIONS_LIST_TITLE }, null, 2));
    }
    return [];
  }

  public async getSupportTeamOptions(): Promise<{ value: string; label: string }[]> {
    try {
      const items = await this.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams", {
        select: ["Id", "Title", "TeamCode", "TeamName", "IsActive"],
        orderBy: [{ field: "Title", ascending: true }],
      });
      if (items && items.length > 0) {
        return items
          .filter((item) => item.IsActive !== false && item.IsActive !== "Ngưng hoạt động" && item.IsActive !== "Inactive")
          .map((item) => {
            const teamName = item.TeamName || item.Title || item.TeamCode || String(item.Id);
            const teamCode = item.TeamCode || item.Title;
            return {
              value: teamName,
              label: teamCode && teamCode !== teamName ? `${teamName} (${teamCode})` : teamName,
            };
          });
      }
    } catch {
      // ignore
    }
    return [];
  }

  public async getProjectOptions(): Promise<{ value: string; label: string; code?: string; name?: string }[]> {
    try {
      const items = await this.getAllItems<any>(ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects", {
        select: ["Id", "Title", "ProjectCode", "Status"],
      });
      if (items && items.length > 0) {
        return items
          .filter((item) => {
            if (item.Status === undefined) return true; // If Status is not set, assume active
            const status = String(item.Status).toLowerCase();
            return status.includes("active") || status.includes("hoạt động") || status.includes("đang triển khai");
          })
          .map((item) => {
            const key = item.ProjectCode || item.Title;
            const label = item.Title;
            return { 
              value: key, 
              label: key && key !== label ? `${key} - ${label}` : label || key,
              code: key,
              name: label
            };
          });
      }
    } catch (error) {
      console.error("[TSS Projects Fetch Error]:", error);
      throw error;
    }
    return [];
  }

  public async getCustomerOptions(): Promise<{ value: string; label: string; code?: string; name?: string }[]> {
    try {
      const items = await this.getAllItems<any>(ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers", {
        select: ["Id", "Title", "CustomerCode", "IsActive"],
      });
      if (items && items.length > 0) {
        return items
          .filter((item) => item.IsActive !== false)
          .map((item) => {
            const key = item.CustomerCode || item.Title;
            const label = item.Title;
            return { 
              value: key, 
              label: key && key !== label ? `${key} - ${label}` : label || key,
              code: key,
              name: label
            };
          });
      }
    } catch (error) {
      console.error("[TSS Customers Fetch Error]:", error);
      throw error;
    }
    return [];
  }

  public async getSeverityOptions(): Promise<{ value: string; label: string; code?: string; name?: string }[]> {
    try {
      const items = await this.getAllItems<any>(ENV_TSS_SEVERITY_LIST_TITLE || "TSS_Severity", {
        select: ["Id", "Title", "SeverityCode"],
      });
      if (items && items.length > 0) {
        return items.map((item) => {
          const key = item.SeverityCode || item.Title;
          const label = item.Title;
          return { 
            value: key, 
            label: key && key !== label ? `${key} - ${label}` : label || key,
            code: key,
            name: label
          };
        });
      }
    } catch (error) {
      console.error("[TSS Severity Fetch Error]:", error);
      throw error;
    }
    return [];
  }

  public async getTechnologyOptions(): Promise<{ value: string; label: string; code?: string; name?: string }[]> {
    // Dữ liệu tĩnh tạm thời (Mock) cho đến khi có danh sách trên SharePoint
    return [
      { value: "React", label: "React", code: "React", name: "React Framework" },
      { value: "SPFx", label: "SPFx", code: "SPFx", name: "SharePoint Framework" },
      { value: "Networking", label: "Networking", code: "Networking", name: "Hạ tầng mạng" },
      { value: "Database", label: "Database", code: "Database", name: "Cơ sở dữ liệu" },
      { value: "Server", label: "Server", code: "Server", name: "Máy chủ Server" },
    ];
  }

  public async getRegionOptions(): Promise<{ value: string; label: string; code?: string; name?: string }[]> {
    // Dữ liệu tĩnh tạm thời (Mock) cho đến khi có danh sách trên SharePoint
    return [
      { value: "NORTH", label: "NORTH - Miền Bắc", code: "NORTH", name: "Miền Bắc" },
      { value: "CENTRAL", label: "CENTRAL - Miền Trung", code: "CENTRAL", name: "Miền Trung" },
      { value: "SOUTH", label: "SOUTH - Miền Nam", code: "SOUTH", name: "Miền Nam" },
      { value: "ALL", label: "ALL - Toàn quốc", code: "ALL", name: "Toàn quốc" },
    ];
  }
}
