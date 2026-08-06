import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { SUPPORT_REGIONS, type SupportRegion } from "@features/supportCore";

import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportProjectDraft } from "../models/ISupportCatalogManagement";

export default class SupportProjectRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<ISupportProject[]> {
    let slaDict: Record<string, string> = {};
    try {
      const slaItems = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, {
        select: ["Id", "Title", "SlaCode"],
      });
      if (slaItems && slaItems.length > 0) {
        slaItems.forEach((s) => {
          const name = s.Title || s.SlaCode || `SLA ${s.Id}`;
          if (s.Id) slaDict[String(s.Id)] = name;
        });
      }
    } catch {
      // ignore SLA lookup failure
    }

    let teamDict: Record<string, string> = {};
    try {
      const teamItems = await this.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams", {
        select: ["Id", "Title", "TeamCode", "TeamName"],
      });
      if (teamItems && teamItems.length > 0) {
        teamItems.forEach((t) => {
          const name = t.TeamName || t.Title || t.TeamCode || `Nhóm hỗ trợ #${t.Id}`;
          if (t.Id) teamDict[String(t.Id)] = name;
        });
      }
    } catch {
      // ignore Team lookup failure
    }

    try {
      const items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "ProjectCode",
          "ProjectName",
          "CustomerId/Id",
          "CustomerId/Title",
          "CustomerIdId",
          "Region",
          "ServiceStartDate",
          "ServiceEndDate",
          "SlaDefinitionId/Id",
          "SlaDefinitionId/Title",
          "SlaDefinitionIdId",
          "SupportTeamId/Id",
          "SupportTeamId/Title",
          "SupportTeamIdId",
          "Status",
        ],
        expand: ["CustomerId", "SlaDefinitionId", "SupportTeamId"],
        orderBy: [{ field: "ProjectCode", ascending: true }],
      });
      return items.map((item) => this.mapProject(item, slaDict, teamDict));
    } catch {
      const items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "ProjectCode",
          "ProjectName",
          "CustomerIdId",
          "SlaDefinitionIdId",
          "SupportTeamIdId",
          "Region",
          "ServiceStartDate",
          "ServiceEndDate",
          "Status",
        ],
        orderBy: [{ field: "ProjectCode", ascending: true }],
      });
      return items.map((item) => this.mapProject(item, slaDict, teamDict));
    }
  }

  public async getRegionChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Region");
      return choices && choices.length > 0 ? choices : ["Toàn quốc", "Miền Bắc", "Miền Trung", "Miền Nam"];
    } catch {
      return ["Toàn quốc", "Miền Bắc", "Miền Trung", "Miền Nam"];
    }
  }

  public async getStatusChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Status");
      return choices && choices.length > 0 ? choices : ["Active", "Inactive", "Draft", "Expired"];
    } catch {
      return ["Active", "Inactive", "Draft", "Expired"];
    }
  }

  public async getSlaOptions(): Promise<{ value: string; label: string }[]> {
    try {
      const items = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE, {
        select: ["Id", "Title", "SlaCode", "Status"],
        orderBy: [{ field: "Title", ascending: true }],
      });
      if (items && items.length > 0) {
        const options = items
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
        return options;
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

  public async getById(id: number): Promise<ISupportProject | undefined> {
    try {
      const item = await this.getItemById<any>(this.getConfiguredListTitle(), id, {
        select: [
          "Id",
          "ProjectCode",
          "ProjectName",
          "CustomerId/Id",
          "CustomerId/Title",
          "CustomerIdId",
          "Region",
          "ServiceStartDate",
          "ServiceEndDate",
          "SlaDefinitionId/Id",
          "SlaDefinitionId/Title",
          "SlaDefinitionIdId",
          "SupportTeamId/Id",
          "SupportTeamId/Title",
          "SupportTeamIdId",
          "Status",
        ],
        expand: ["CustomerId", "SlaDefinitionId", "SupportTeamId"],
      });
      return item ? this.mapProject(item) : undefined;
    } catch {
      const item = await this.getItemById<any>(this.getConfiguredListTitle(), id);
      return item ? this.mapProject(item) : undefined;
    }
  }

  public async create(draft: ISupportProjectDraft): Promise<ISupportProject> {
    const payload: Record<string, any> = {
      Title: draft.code || draft.projectName,
      ProjectCode: draft.code,
      ProjectName: draft.projectName || draft.code,
      Region: this.formatRegionForSharePoint(draft.owningRegion),
      ServiceStartDate: draft.customerServiceStartAt.toISOString(),
      ServiceEndDate: draft.customerServiceEndAt.toISOString(),
      Status: (draft as any).status || (draft.isActive !== false ? "Active" : "Inactive"),
    };

    const customerId = await this.resolveCustomerId(draft.customerName);
    if (customerId) {
      payload.CustomerIdId = customerId;
    } else if (draft.customerName) {
      throw new Error(`Khách hàng "${draft.customerName}" chưa có trên danh sách TSS_Customers của SharePoint.`);
    }

    if (draft.slaPolicy) {
      const slaId = await this.resolveSlaId(draft.slaPolicy);
      if (slaId) {
        payload.SlaDefinitionIdId = slaId;
      } else {
        throw new Error(`Gói SLA "${draft.slaPolicy}" chưa có trên danh sách TSS_SLADefinitions của SharePoint.`);
      }
    }

    if (draft.supportTeam) {
      const teamId = await this.resolveTeamId(draft.supportTeam);
      if (teamId) {
        payload.SupportTeamIdId = teamId;
      } else {
        throw new Error(`Đội hỗ trợ "${draft.supportTeam}" chưa có trên danh sách TSS_SupportTeams của SharePoint.`);
      }
    }

    const created = await this.addItem<any>(this.getConfiguredListTitle(), payload);
    const fullProject = await this.getById(created.Id);
    return fullProject || this.mapProject(created);
  }

  public async update(id: number, draft: ISupportProjectDraft): Promise<ISupportProject> {
    const payload: Record<string, any> = {
      Title: draft.code || draft.projectName,
      ProjectCode: draft.code,
      ProjectName: draft.projectName || draft.code,
      Region: this.formatRegionForSharePoint(draft.owningRegion),
      ServiceStartDate: draft.customerServiceStartAt.toISOString(),
      ServiceEndDate: draft.customerServiceEndAt.toISOString(),
      Status: (draft as any).status || (draft.isActive !== false ? "Active" : "Inactive"),
    };

    const customerId = await this.resolveCustomerId(draft.customerName);
    if (customerId) {
      payload.CustomerIdId = customerId;
    } else if (draft.customerName) {
      throw new Error(`Khách hàng "${draft.customerName}" chưa có trên danh sách TSS_Customers của SharePoint.`);
    }

    if (draft.slaPolicy) {
      const slaId = await this.resolveSlaId(draft.slaPolicy);
      if (slaId) {
        payload.SlaDefinitionIdId = slaId;
      } else {
        throw new Error(`Gói SLA "${draft.slaPolicy}" chưa có trên danh sách TSS_SLADefinitions của SharePoint.`);
      }
    }

    if (draft.supportTeam) {
      const teamId = await this.resolveTeamId(draft.supportTeam);
      if (teamId) {
        payload.SupportTeamIdId = teamId;
      } else {
        throw new Error(`Đội hỗ trợ "${draft.supportTeam}" chưa có trên danh sách TSS_SupportTeams của SharePoint.`);
      }
    }

    await this.updateItem(this.getConfiguredListTitle(), id, payload);
    const updated = await this.getById(id);
    return updated || { id, ...draft };
  }

  private async resolveCustomerId(customerNameOrCode: string): Promise<number | undefined> {
    if (!customerNameOrCode) return undefined;
    const num = Number(customerNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    try {
      const customers = await this.getAllItems<any>(ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers", {
        select: ["Id", "CustomerCode", "CustomerName", "Title"],
      });
      if (!customers || customers.length === 0) return undefined;

      const target = customerNameOrCode.trim().toLowerCase();
      // 1. Exact match
      let match = customers.find(
        (c) =>
          (c.CustomerCode && String(c.CustomerCode).trim().toLowerCase() === target) ||
          (c.CustomerName && String(c.CustomerName).trim().toLowerCase() === target) ||
          (c.Title && String(c.Title).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = customers.find(
          (c) =>
            (c.CustomerCode && String(c.CustomerCode).trim().toLowerCase().includes(target)) ||
            (c.CustomerName && String(c.CustomerName).trim().toLowerCase().includes(target)) ||
            (c.Title && String(c.Title).trim().toLowerCase().includes(target)) ||
            target.includes(String(c.CustomerName || "").trim().toLowerCase()) ||
            target.includes(String(c.CustomerCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : customers[0].Id;
    } catch {
      // ignore
    }
    return undefined;
  }

  private async resolveSlaId(slaCodeOrTitle: string): Promise<number | undefined> {
    if (!slaCodeOrTitle) return undefined;
    const num = Number(slaCodeOrTitle);
    if (!isNaN(num) && num > 0) return num;

    try {
      const slas = await this.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE || "TSS_SLADefinitions", {
        select: ["Id", "SlaCode", "Title"],
      });
      if (!slas || slas.length === 0) return undefined;

      const target = slaCodeOrTitle.trim().toLowerCase();
      // 1. Exact match
      let match = slas.find(
        (s) =>
          (s.SlaCode && String(s.SlaCode).trim().toLowerCase() === target) ||
          (s.Title && String(s.Title).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = slas.find(
          (s) =>
            (s.SlaCode && String(s.SlaCode).trim().toLowerCase().includes(target)) ||
            (s.Title && String(s.Title).trim().toLowerCase().includes(target)) ||
            target.includes(String(s.SlaCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : slas[0].Id;
    } catch {
      // ignore
    }
    return undefined;
  }

  private async resolveTeamId(teamNameOrCode: string): Promise<number | undefined> {
    if (!teamNameOrCode) return undefined;
    const num = Number(teamNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    try {
      const teams = await this.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams", {
        select: ["Id", "TeamCode", "TeamName", "Title"],
      });
      if (!teams || teams.length === 0) return undefined;

      const target = teamNameOrCode.trim().toLowerCase();
      // 1. Exact match
      let match = teams.find(
        (t) =>
          (t.TeamName && String(t.TeamName).trim().toLowerCase() === target) ||
          (t.TeamCode && String(t.TeamCode).trim().toLowerCase() === target) ||
          (t.Title && String(t.Title).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = teams.find(
          (t) =>
            (t.TeamName && String(t.TeamName).trim().toLowerCase().includes(target)) ||
            (t.TeamCode && String(t.TeamCode).trim().toLowerCase().includes(target)) ||
            target.includes(String(t.TeamName || "").trim().toLowerCase()) ||
            target.includes(String(t.TeamCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : teams[0].Id;
    } catch {
      // ignore
    }
    return undefined;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) {
      throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  private mapProject(item: any, slaDict: Record<string, string> = {}, teamDict: Record<string, string> = {}): ISupportProject {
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

  private formatRegionForSharePoint(region: SupportRegion): string {
    switch (region) {
      case "All": return "Toàn Quốc";
      case "North": return "Bắc";
      case "Central": return "Trung";
      case "South": return "Nam";
      default: return region;
    }
  }

  private getSupportRegion(value: any): SupportRegion {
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

  private getRequiredDate(item: any, field: string): Date {
    const value = item[field];
    if (typeof value !== "string" || !value) return new Date();
    const d = new Date(value);
    return isNaN(d.getTime()) ? new Date() : d;
  }
}
