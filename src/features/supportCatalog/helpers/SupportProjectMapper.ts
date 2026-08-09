import { type SupportRegion } from "@features/supportCore";
import type { ISupportProject } from "../models/ISupportProject";

export class SupportProjectMapper {
  public static mapProject(item: any, slaDict: Record<string, string> = {}, teamDict: Record<string, string> = {}): ISupportProject {
    let customerName = "";
    if (typeof item.CustomerId === "object" && item.CustomerId) {
      customerName = item.CustomerId.Title || item.CustomerId.CustomerName || item.CustomerId.CustomerCode || "";
    } else if (typeof item.CustomerName === "string" && item.CustomerName.trim()) {
      customerName = item.CustomerName.trim();
    } else if (typeof item.CustomerId === "string" && item.CustomerId.trim()) {
      customerName = item.CustomerId.trim();
    } else {
      customerName = item.CustomerIdId ? `Khách hàng #${item.CustomerIdId}` : "Chưa chọn Khách hàng";
    }

    let slaPolicy: string | undefined;
    const slaObj = item.SlaDefinitionId || item.SlaDefinition || item.SlaPolicy || item.SLA;
    if (slaObj && typeof slaObj === "object") {
      slaPolicy = slaObj.Title || slaObj.SlaCode || slaObj.Name || slaObj.Value;
    } else if (typeof item.SlaDefinitionId === "string" && item.SlaDefinitionId.trim()) {
      slaPolicy = item.SlaDefinitionId.trim();
    }
    
    if (!slaPolicy) {
      const rawSlaId = item.SlaDefinitionIdId || (typeof item.SlaDefinitionId === "number" ? item.SlaDefinitionId : undefined);
      if (rawSlaId !== undefined && rawSlaId !== null && rawSlaId !== "") {
        const idKey = String(rawSlaId).trim();
        slaPolicy = slaDict[idKey] || `SLA ${idKey}`;
      }
    }

    let supportTeam: string | undefined;
    const teamObj = item.SupportTeamId || item.SupportTeam || item.Team;
    if (teamObj && typeof teamObj === "object") {
      supportTeam = teamObj.TeamName || teamObj.Title || teamObj.TeamCode || teamObj.Name;
    } else if (typeof item.SupportTeamId === "string" && item.SupportTeamId.trim()) {
      supportTeam = item.SupportTeamId.trim();
    }

    if (!supportTeam) {
      const rawTeamId = item.SupportTeamIdId || (typeof item.SupportTeamId === "number" ? item.SupportTeamId : undefined);
      if (rawTeamId !== undefined && rawTeamId !== null && rawTeamId !== "") {
        const teamKey = String(rawTeamId).trim();
        supportTeam = teamDict[teamKey] || `Nhóm hỗ trợ #${teamKey}`;
      }
    }

    const customerServiceStartAt = this.getRequiredDate(item, "ServiceStartDate");
    const customerServiceEndAt = this.getRequiredDate(item, "ServiceEndDate");

    const rawStatus = typeof item.Status === "object" ? String(item.Status?.Value || item.Status?.Title || item.Status?.Label || "") : String(item.Status || "").trim();
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let computedStatus = rawStatus;
    if (computedStatus.toLowerCase() === "draft" || computedStatus === "bản nháp") {
      computedStatus = "Draft";
    } else if (computedStatus.toLowerCase() === "inactive" || computedStatus === "ngưng áp dụng") {
      computedStatus = "Inactive";
    } else if (computedStatus.toLowerCase() === "expired" || computedStatus === "hết hạn") {
      computedStatus = "Expired";
    } else {
      if (item.Status === false) {
        computedStatus = "Inactive";
      } else if (customerServiceEndAt && customerServiceEndAt < today) {
        computedStatus = "Expired";
      } else if (!customerName || customerName.startsWith("Chưa chọn") || !slaPolicy || !supportTeam) {
        computedStatus = "Draft";
      } else {
        computedStatus = "Active";
      }
    }

    const isActive = computedStatus.toLowerCase() === "active" || computedStatus === "Đang áp dụng" || item.Status === true;

    return {
      id: typeof item.Id === "number" ? item.Id : 0,
      code: typeof item.ProjectCode === "string" ? item.ProjectCode : "",
      projectName: typeof item.ProjectName === "string" ? item.ProjectName : item.ProjectCode || "",
      customerName,
      owningRegion: this.getSupportRegion(item.Region || item.OwningRegion || item.RegionName || item.KhuVuc),
      customerServiceStartAt,
      customerServiceEndAt,
      slaPolicy,
      supportTeam,
      isActive,
      status: computedStatus,
    };
  }

  public static formatRegionForSharePoint(region: SupportRegion): string {
    switch (region) {
      case "All": return "Toàn Quốc";
      case "North": return "Bắc";
      case "Central": return "Trung";
      case "South": return "Nam";
      default: return region;
    }
  }

  public static getSupportRegion(value: any): SupportRegion {
    let str = "";
    if (typeof value === "string") {
      str = value;
    } else if (Array.isArray(value) && value.length > 0) {
      const first = value[0];
      str = typeof first === "string" ? first : String(first?.Value || first?.Title || first?.Label || first?.LookupValue || "");
    } else if (value && typeof value === "object") {
      str = String(value.Value || value.Title || value.Label || value.LookupValue || "");
    }

    str = str.trim();

    if (/toàn quốc|toan quoc|all|national|việt nam/i.test(str)) return "All" as SupportRegion;
    if (/nam|south|hcm|hồ chí minh|mn/i.test(str)) return "South";
    if (/trung|central|đà nẵng|mt/i.test(str)) return "Central";
    if (/bắc|north|hn|hà nội|mb/i.test(str)) return "North";

    return (str as SupportRegion) || "North";
  }

  public static getRequiredDate(item: any, field: string): Date {
    const value = item[field];
    if (typeof value !== "string" || !value) return new Date();
    const d = new Date(value);
    return isNaN(d.getTime()) ? new Date() : d;
  }
}
