import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_EMPLOYEES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

export default class CatalogLookupRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getVendorOptions(): Promise<{ value: string; label: string; id: number; vendorName?: string; vendorCode?: string; vendorID?: string }[]> {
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
            const vName = item.VendorName || item.Title || item.VendorID || item.VendorCode || String(item.Id);
            const vCode = item.VendorID || item.VendorCode || item.VendorName || item.Title;
            return {
              value: String(item.Id),
              label: vCode && vCode !== vName ? `${vName} (${vCode})` : vName,
              id: item.Id,
              vendorName: item.VendorName || item.Title || vName,
              vendorCode: vCode,
              vendorID: vCode,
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

  public async getEmployeeOptions(): Promise<{ value: string; label: string; id: number }[]> {
    try {
      const listTitle = ENV_TSS_EMPLOYEES_LIST_TITLE || "TSS_Employees";
      const items = await this.getAllItems<any>(listTitle);
      if (items && items.length > 0) {
        return items.map((item) => {
          const fullName = item.FullName || item.Title || String(item.Id);
          return {
            value: String(item.Id),
            label: fullName,
            id: typeof item.Id === "number" ? item.Id : 0,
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
      let items: any[] = [];
      try {
        items = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE || "TSS_SLADefinitions", {
          select: ["Id", "Title", "SlaCode", "Status"],
          orderBy: [{ field: "Title", ascending: true }],
        });
      } catch {
        try {
          items = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE || "TSS_SLADefinitions", {
            select: ["Id", "Title", "SlaCode"],
          });
        } catch {
          items = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE || "TSS_SLADefinitions");
        }
      }

      if (items && items.length > 0) {
        const filtered = items.filter((item) => {
          if (!item.Title && !item.SlaCode) return false;
          if (item.Status) {
            const status = String(item.Status).toLowerCase().trim();
            return status.includes("published") || status.includes("ban hành") || status.includes("active") || status.includes("áp dụng");
          }
          return true;
        });

        const listToMap = filtered.length > 0 ? filtered : items;
        return listToMap.map((item) => {
          const name = item.Title || item.SlaCode;
          return {
            value: name,
            label: item.SlaCode && item.SlaCode !== name ? `${name} (${item.SlaCode})` : name,
          };
        });
      }
    } catch (error) {
      console.error("[getSlaOptions error]:", error);
    }

    return [
      { value: "SLA-GOLD", label: "SLA-GOLD (24/7 - Phản hồi 15p)" },
      { value: "SLA-SILVER", label: "SLA-SILVER (8/5 - Phản hồi 1h)" },
      { value: "SLA-BRONZE", label: "SLA-BRONZE (8/5 - Phản hồi 4h)" },
    ];
  }

  public async getSupportTeamOptions(): Promise<{ value: string; label: string }[]> {
    try {
      let items: any[] = [];
      try {
        items = await this.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams", {
          select: ["Id", "Title", "TeamCode", "TeamName", "IsActive"],
          orderBy: [{ field: "Title", ascending: true }],
        });
      } catch {
        try {
          items = await this.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams", {
            select: ["Id", "Title", "TeamCode", "TeamName"],
          });
        } catch {
          items = await this.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams");
        }
      }

      if (items && items.length > 0) {
        const filtered = items.filter((item) => {
          if (item.IsActive === false || item.IsActive === 0 || item.IsActive === "0" || item.IsActive === "false") return false;
          if (item.Status) {
            const status = String(item.Status).toLowerCase().trim();
            if (status.includes("ngưng") || status.includes("inactive") || status.includes("false")) return false;
          }
          return true;
        });

        const listToMap = filtered.length > 0 ? filtered : items;
        return listToMap.map((item) => {
          const teamName = item.TeamName || item.Title || item.TeamCode || `Nhóm hỗ trợ #${item.Id}`;
          const teamCode = item.TeamCode || item.Title;
          return {
            value: teamName,
            label: teamCode && teamCode !== teamName ? `${teamName} (${teamCode})` : teamName,
          };
        });
      }
    } catch (err) {
      console.error("[getSupportTeamOptions error]:", err);
    }

    return [
      { value: "Đội Kỹ thuật Mạng", label: "Đội Kỹ thuật Mạng (TEAM-NET)" },
      { value: "Đội Hệ thống", label: "Đội Hệ thống (TEAM-SYS)" },
      { value: "Đội Phần mềm", label: "Đội Phần mềm (TEAM-APP)" },
      { value: "Đội An toàn thông tin", label: "Đội An toàn thông tin (TEAM-SEC)" },
    ];
  }

  public async getProjectOptions(): Promise<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]> {
    try {
      let items: any[] = [];
      try {
        items = await this.getAllItems<any>(ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects", {
          select: ["Id", "Title", "ProjectCode", "ProjectName", "Status", "CustomerId/Id", "CustomerId/Title", "CustomerIdId"],
          expand: ["CustomerId"],
        });
      } catch {
        items = await this.getAllItems<any>(ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects", {
          select: ["Id", "Title", "ProjectCode", "ProjectName", "Status", "CustomerId", "CustomerIdId"],
        });
      }

      if (items && items.length > 0) {
        return items
          .map((item) => {
            const projName = item.ProjectName || item.Title || item.ProjectCode;
            const projCode = item.ProjectCode || projName;
            const label = projCode && projCode !== projName ? `${projCode} - ${projName}` : projName || projCode;
            const custObj = typeof item.CustomerId === "object" && item.CustomerId ? item.CustomerId : {};
            const custId = custObj.Id || item.CustomerIdId || (typeof item.CustomerId === "number" || typeof item.CustomerId === "string" ? item.CustomerId : undefined);
            const custLookupTitle = custObj.Title || custObj.CustomerCode || custObj.CustomerName || (typeof item.CustomerId === "string" ? item.CustomerId : undefined);
            return { 
              value: projCode, 
              label,
              code: projCode,
              name: projName,
              customerId: custId,
              customerCode: custLookupTitle,
              customerName: custLookupTitle,
              id: item.Id,
            };
          });
      }
    } catch (error) {
      console.error("[TSS Projects Fetch Error]:", error);
    }
    return [];
  }

  public async getCustomerOptions(): Promise<{ value: string; label: string; code?: string; name?: string; phone?: string; email?: string; id?: number | string }[]> {
    try {
      const custItems = await this.getAllItems<any>(ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers", {
        select: ["Id", "Title", "CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "IsActive"],
      });
      if (custItems && custItems.length > 0) {
        return custItems
          .filter((item) => item.IsActive !== false && item.IsActive !== "Inactive" && item.IsActive !== "Ngưng hoạt động")
          .map((item) => {
            const code = item.CustomerCode || item.Title;
            const name = item.CustomerName || item.Title;
            const key = code;
            return { 
              value: key, 
              label: code && code !== name ? `${code} - ${name}` : name || code,
              code: code,
              name: name,
              phone: item.CustomerPhone || "",
              email: item.CustomerEmail || "",
              id: item.Id,
            };
          });
      }

      // Fallback: extract unique customers from TSS_Projects if TSS_Customers is empty
      const projectOpts = await this.getProjectOptions();
      const uniqueCustomersMap = new Map<string, { value: string; label: string; code?: string; name?: string; phone?: string; email?: string; id?: number | string }>();

      projectOpts.forEach((p) => {
        const custCode = p.customerCode || (p.customerId ? String(p.customerId) : "");
        if (!custCode) return;

        const code = String(custCode).trim();
        const name = p.customerName || code;
        const label = code && code !== name ? `${code} - ${name}` : name || code;

        const normKey = String(code).toLowerCase();
        if (!uniqueCustomersMap.has(normKey)) {
          uniqueCustomersMap.set(normKey, {
            value: code,
            label,
            code,
            name,
            phone: "",
            email: "",
            id: p.customerId,
          });
        }
      });

      return Array.from(uniqueCustomersMap.values());
    } catch (error) {
      console.error("[TSS Customers Fetch Error]:", error);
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

  public async getAssetOptions(): Promise<{ value: string; label: string; serial?: string; name?: string; code?: string; projectId?: string | number }[]> {
    try {
      const items = await this.getAllItems<any>("TSS_Devices");
      if (items && items.length > 0) {
        return items.map((item) => {
          const code = item.DeviceCode || item.Title;
          const name = item.DeviceName || item.Title;
          const serial = item.SerialNumberNormalized || "";
          if (!code && !name) return null;
          const labelParts = [];
          if (code) labelParts.push(code);
          if (name && name !== code) labelParts.push(name);
          const label = labelParts.join(" - ");
          return {
            value: String(item.Id),
            label,
            subtitle: serial ? `SN: ${serial}` : undefined,
            code,
            serial,
            name,
            projectId: item.SupportProjectIdId || item.ProjectIdId || item.SupportProjectId || item.ProjectId || item.Project,
          };
        }).filter(Boolean) as any[];
      }
    } catch {
      // ignore
    }
    return [];
  }
  public async getDeviceOptions(): Promise<{ value: string; label: string }[]> {
    return this.getAssetOptions();
  }

  public async searchDeviceOptions(keyword: string, selectedIds: readonly string[] = [], nextLink?: string): Promise<{ options: { value: string; label: string; subtitle?: string; serial?: string }[]; nextLink?: string }> {
    let items: any[];
    let responseNextLink: string | undefined;
    if (nextLink) {
      const page = await this.getItemsByUrl<any>(nextLink);
      items = page.items;
      responseNextLink = page.nextLink;
    } else {
    const normalizedKeyword = keyword.trim().replace(/'/g, "''");
    const validSelectedIds = selectedIds
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0);
    const keywordFilter = normalizedKeyword
      ? `(substringof('${normalizedKeyword}',DeviceCode) or substringof('${normalizedKeyword}',DeviceName) or substringof('${normalizedKeyword}',SerialNumberNormalized))`
      : "";
    const selectedFilter = validSelectedIds.length > 0
      ? `(${validSelectedIds.map((id) => `Id eq ${id}`).join(" or ")})`
      : "";
    const filter = keywordFilter && selectedFilter
      ? `(${keywordFilter} or ${selectedFilter})`
      : keywordFilter || selectedFilter || undefined;

      const page = await this.getItems<any>("TSS_Devices", {
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
        filter,
        top: 50,
        orderBy: [{ field: "DeviceCode", ascending: true }],
      });
      items = page.items;
      responseNextLink = page.nextLink;
    }

    const options = items
      .map((item) => {
        const code = item.DeviceCode || item.Title;
        const name = item.DeviceName || item.Title;
        const serial = item.SerialNumberNormalized || "";
        if (!code && !name) return null;
        return {
          value: String(item.Id),
          label: code && name && code !== name ? `${code} - ${name}` : code || name,
          subtitle: serial ? `SN: ${serial}` : undefined,
          serial,
        };
      })
      .filter(Boolean) as { value: string; label: string; subtitle?: string; serial?: string }[];
    return { options, nextLink: responseNextLink };
  }

  public async getPoOptions(): Promise<{ value: string; label: string }[]> {
    try {
      const items = await this.getAllItems<any>("TSS_ProjectPos");
      if (items && items.length > 0) {
        return items.map((item) => {
          const code = item.POCode || item.Title;
          const name = item.POName || item.Title;
          const label = code && code !== name ? `${code} - ${name}` : name || code;
          return {
            value: String(item.Id),
            label,
          };
        }).filter(Boolean) as any[];
      }
    } catch {
      // ignore
    }
    return [];
  }


}
