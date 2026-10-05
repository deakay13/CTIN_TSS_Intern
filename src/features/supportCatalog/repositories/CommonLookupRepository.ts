import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_EMPLOYEES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { getEmployeeDisplayName } from "@core/helper/employeeHelper";
import { normalizeSupportCategoryActive } from "./SupportCategoryHelper";

export default class CommonLookupRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getVendorOptions(): Promise<{ value: string; label: string; id: number; vendorName?: string; vendorCode?: string; vendorID?: string }[]> {
    try {
      const items = await this.getAllItems<any>("TSS_Vendor", {
        select: ["Id", "VendorID", "VendorName", "IsActive"], top: 500,
      });
      const options = new Map<number, { value: string; label: string; id: number; vendorName?: string; vendorCode?: string; vendorID?: string }>();
      (items || []).forEach((item) => {
        const id = Number(item?.Id);
        if (!Number.isInteger(id) || id <= 0) return;

        const activeValue = item?.IsActive && typeof item.IsActive === "object"
          ? item.IsActive.Value || item.IsActive.Title
          : item?.IsActive;
        if (!normalizeSupportCategoryActive(activeValue)) return;

        const vendorName = [item?.VendorName]
          .find((value) => typeof value === "string" && value.trim())?.trim() || "";
        const vendorCode = [item?.VendorID]
          .find((value) => typeof value === "string" && value.trim())?.trim() || "";
        if (!vendorName && !vendorCode) return;

        const displayName = vendorName || vendorCode;
        const label = vendorCode && vendorCode !== displayName
          ? `${displayName} (${vendorCode})`
          : displayName;
        if (!options.has(id)) {
          options.set(id, {
            value: String(id),
            label,
            id,
            vendorName: displayName,
            vendorCode: vendorCode || undefined,
            vendorID: vendorCode || undefined,
          });
        }
      });
      return Array.from(options.values());
    } catch (error) {
      throw new Error(`Không thể tải Nhà cung cấp. ${error instanceof Error ? error.message : String(error)}`);
    }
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
          const fullName = getEmployeeDisplayName(item, String(item.Id));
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
          select: ["Id", "Title", "SlaCode", "Status", "EffectiveFrom", "EffectiveTo"],
          orderBy: [{ field: "SlaCode", ascending: true }],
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
          if (!Number.isInteger(Number(item.Id))) return false;
          const now = Date.now();
          const effectiveFrom = item.EffectiveFrom ? new Date(item.EffectiveFrom).getTime() : undefined;
          const effectiveTo = item.EffectiveTo ? new Date(item.EffectiveTo).getTime() : undefined;
          if ((effectiveFrom && effectiveFrom > now) || (effectiveTo && effectiveTo < now)) return false;
          if (!item.Title && !item.SlaCode) return false;
          if (item.Status) {
            const status = String(item.Status).toLowerCase().trim();
            return status.includes("published") || status.includes("ban hành") || status.includes("active") || status.includes("áp dụng");
          }
          return true;
        });

        const listToMap = filtered;
        return listToMap.map((item) => {
          const code = String(item.SlaCode || "").trim();
          const name = String(item.Title || "").trim();
          return {
            value: String(item.Id),
            label: code && name && code !== name ? `${code} - ${name}` : code || name,
          };
        });
      }
      return [];
    } catch (error) {
      console.error("[getSlaOptions error]:", error);
      throw error;
    }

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
    return [
      { value: "React", label: "React", code: "React", name: "React Framework" },
      { value: "SPFx", label: "SPFx", code: "SPFx", name: "SharePoint Framework" },
      { value: "Networking", label: "Networking", code: "Networking", name: "Hạ tầng mạng" },
      { value: "Database", label: "Database", code: "Database", name: "Cơ sở dữ liệu" },
      { value: "Server", label: "Server", code: "Server", name: "Máy chủ Server" },
    ];
  }

  public async getRegionOptions(): Promise<{ value: string; label: string; code?: string; name?: string }[]> {
    return [
      { value: "NORTH", label: "NORTH - Miền Bắc", code: "NORTH", name: "Miền Bắc" },
      { value: "CENTRAL", label: "CENTRAL - Miền Trung", code: "CENTRAL", name: "Miền Trung" },
      { value: "SOUTH", label: "SOUTH - Miền Nam", code: "SOUTH", name: "Miền Nam" },
      { value: "ALL", label: "ALL - Toàn quốc", code: "ALL", name: "Toàn quốc" },
    ];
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
