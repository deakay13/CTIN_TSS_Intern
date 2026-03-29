import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import {
  ENV_SRM_TARGET_SITE_URL,
  ENV_PROJECT_DETAIL_LIST_PREFIX,
} from "@config/EnvConfig";
import { createLogger, convertFromVietnameseFormat } from "@core/helper";
import type { IProject, IProjectSPItem, IProjectInput, IProjectHistoryEvent } from "../models/IProject";

const logger = createLogger("ProjectRepository");

const LIST_TITLE = ENV_PROJECT_DETAIL_LIST_PREFIX || "LST_Projects";

const SELECT_FIELDS = [
  "Id",
  "ProjectCode",
  "ProjectInternalCode",
  "Title",
  "Description",
  "StartDate",
  "Milestone/Id",
  "Milestone/Title",
  "Progress/Id",
  "Progress/Title",
  "Status/Id",
  "Status/Title",
  "Customer",
  "BusinessUnit",
  "AM",
  "Technologies/Id",
  "Technologies/Title",
  "Leader/Id",
  "Leader/Title",
  "Leader/EMail",
  "Members/Id",
  "Members/Title",
  "Members/EMail",
  "Created",
  "Modified",
  "IsDeleted",
  "Histories"
];

const EXPAND_FIELDS = [
  "Milestone",
  "Progress",
  "Status",
  "Technologies",
  "Leader",
  "Members",
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function extractLookup(field: any): { Id: number; Title?: string } | undefined {
  if (!field) return undefined;
  if (field.Id) return { Id: field.Id, Title: field.Title };
  return undefined;
}

function extractMultiLookupIds(field: any): number[] {
  if (!field) return [];
  if (Array.isArray(field.results))
    return field.results.map((r: any) => r.Id).filter(Boolean);
  if (Array.isArray(field))
    return (field as any[]).map((r) => r.Id).filter(Boolean);
  if (field.Id) return [field.Id];
  return [];
}

function extractMultiLookupTitles(field: any): string[] {
  if (!field) return [];
  if (Array.isArray(field.results))
    return field.results.map((r: any) => r.Title).filter(Boolean);
  if (Array.isArray(field))
    return (field as any[]).map((r) => r.Title).filter(Boolean);
  if (field.Title) return [field.Title];
  return [];
}

function extractPersonIds(field: any): number[] {
  if (!field) return [];
  if (Array.isArray(field.results))
    return field.results.map((r: any) => r.Id).filter(Boolean);
  if (Array.isArray(field))
    return (field as any[]).map((r) => r.Id).filter(Boolean);
  if (field.Id) return [field.Id];
  return [];
}

function extractPersonNames(field: any): string[] {
  if (!field) return [];
  if (Array.isArray(field.results))
    return field.results.map((r: any) => r.Title || r.EMail).filter(Boolean);
  if (Array.isArray(field))
    return (field as any[]).map((r) => r.Title || r.EMail).filter(Boolean);
  if (field.Title || field.EMail) return [field.Title || field.EMail];
  return [];
}

function extractPersonEmails(field: any): string[] {
  if (!field) return [];
  if (Array.isArray(field.results))
    return field.results.map((r: any) => r.EMail).filter(Boolean);
  if (Array.isArray(field))
    return (field as any[]).map((r) => r.EMail).filter(Boolean);
  if (field.EMail) return [field.EMail];
  return [];
}

function parseHistories(historiesStr?: string): IProjectHistoryEvent[] {
  if (!historiesStr) return [];
  try {
    return JSON.parse(historiesStr) || [];
  } catch (err) {
    return [];
  }
}

function mapProject(item: any): IProject {
  const milestone = extractLookup(item.Milestone);
  const progress = extractLookup(item.Progress);
  const status = extractLookup(item.Status);
  const leader = extractLookup(item.Leader);

  return {
    id: item.Id,
    projectCode: item.ProjectCode || undefined,
    internalCode: item.ProjectInternalCode || "",
    title: item.Title || "",
    description: item.ProjectDescription || "",
    startDate: item.StartDate || undefined,
    milestoneId: milestone?.Id,
    milestoneTitle: milestone?.Title,
    progressId: progress?.Id,
    progressTitle: progress?.Title,
    statusId: status?.Id,
    statusTitle: status?.Title,
    customer: item.Customer || "",
    businessUnitCode: item.BusinessUnit || "",
    am: item.AM || "",
    technologyIds: extractMultiLookupIds(item.Technologies),
    technologyTitles: extractMultiLookupTitles(item.Technologies),
    leaderId: leader?.Id,
    leaderName: leader?.Title,
    leaderEmail: item.Leader?.EMail || undefined,
    memberIds: extractPersonIds(item.Members),
    memberNames: extractPersonNames(item.Members),
    memberEmails: extractPersonEmails(item.Members),
    isSyncedFromPMS: item.IsSyncedFromPMS ?? false,
    lastSyncAt: item.LastSyncAt || undefined,
    departmentCode: item.DepartmentCode || undefined,
    isDeleted: item.IsDeleted ?? false,
    histories: parseHistories(item.Histories),
    createdAt: item.Created || "",
    modifiedAt: item.Modified || "",
  };
}

// ── Repository ────────────────────────────────────────────────────────────────

export default class ProjectRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
  }

  public async getAll(): Promise<IProject[]> {
    try {
      const items = await this.getAllItems<any>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: "IsDeleted ne 1",
      });
      return items.map(mapProject);
    } catch (err) {
      logger.error("getAll error:", err);
      return [];
    }
  }

  public async getById(id: number): Promise<IProject | undefined> {
    try {
      const item = await this.getItemById<any>(LIST_TITLE, id, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
      });
      if (!item) return undefined;
      return mapProject(item);
    } catch (err) {
      logger.error(`getById(${id}) error:`, err);
      return undefined;
    }
  }

  public async create(payload: IProjectInput & { internalCode: string }): Promise<IProject> {
    const body = await this.buildSPPayload(payload);
    body.Histories = this.appendHistory(undefined, "Khởi tạo dự án", "Hệ thống cấp mã nội bộ " + payload.internalCode);
    const result = await this.addItem(LIST_TITLE, body);
    const created = await this.getById(result.Id);
    if (!created) throw new Error("Không thể tải dự án sau khi tạo.");
    return created;
  }

  public async update(id: number, payload: IProjectInput): Promise<IProject> {
    const oldItem = await this.getItemById<any>(LIST_TITLE, id, { select: ['Histories'] });
    const body = await this.buildSPPayload(payload);
    body.Histories = this.appendHistory(oldItem?.Histories, "Cập nhật thông tin dự án");
    
    await this.updateItem(LIST_TITLE, id, body);
    const updated = await this.getById(id);
    if (!updated) throw new Error("Không thể tải dự án sau khi cập nhật.");
    return updated;
  }

  public async delete(id: number): Promise<void> {
    const oldItem = await this.getItemById<any>(LIST_TITLE, id, { select: ['Histories'] });
    const Histories = this.appendHistory(oldItem?.Histories, "Xoá dự án");
    await this.updateItem(LIST_TITLE, id, { IsDeleted: true, Histories });
  }

  /** Lấy internalCode lớn nhất hiện có để auto-gen mã mới */
  public async getLastInternalCode(): Promise<string | null> {
    try {
      const items = await this.getItems<any>(LIST_TITLE, {
        select: ["ProjectInternalCode"],
        filter: "IsDeleted ne 1",
        orderBy: [{ field: "Id", ascending: false }],
        top: 1,
      });
      return items.items[0]?.ProjectInternalCode || null;
    } catch {
      return null;
    }
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private appendHistory(
    existingHistoriesStr: string | undefined,
    action: string,
    details?: string
  ): string {
    const arr = parseHistories(existingHistoriesStr);
    const event: IProjectHistoryEvent = {
       action,
       timestamp: new Date().toISOString(),
       actorName: this.context.pageContext?.user?.displayName || "System",
       actorEmail: this.context.pageContext?.user?.email || "system@local",
       details
    };
    arr.push(event);
    return JSON.stringify(arr);
  }

  private async buildSPPayload(payload: IProjectInput & { internalCode?: string }): Promise<Record<string, any>> {
    const body: Record<string, any> = {
      Title: payload.title,
      Description: payload.description,
      Customer: payload.customer,
      BusinessUnit: payload.businessUnitCode,
      AM: payload.am,
    };

    if (payload.internalCode) body.ProjectInternalCode = payload.internalCode;
    if (payload.projectCode !== undefined) body.ProjectCode = payload.projectCode;
    if (payload.startDate) {
      // DateField có thể trả về DD/MM/YYYY — SP cần ISO format
      const dateStr = payload.startDate;
      const iso = dateStr.includes("/")
        ? convertFromVietnameseFormat(dateStr)
        : dateStr;
      if (iso) body.StartDate = iso;
    }
    if (payload.milestoneId) body.MilestoneId = payload.milestoneId;
    else body.MilestoneId = null;

    if (payload.progressId) body.ProgressId = payload.progressId;
    else body.ProgressId = null;

    if (payload.statusId) body.StatusId = payload.statusId;
    else body.StatusId = null;

    // Technologies — Multi-value Lookup
    if (payload.technologyIds && payload.technologyIds.length > 0) {
      body["TechnologiesId"] = { results: payload.technologyIds };
    } else if (payload.technologyIds && payload.technologyIds.length === 0) {
      body["TechnologiesId"] = { results: [] };
    }

    // Leader — single person
    if (payload.leaderEmail) {
      const leaderId = await this.ensureUser(payload.leaderEmail);
      if (leaderId) body.LeaderId = leaderId;
    } else if (payload.leaderEmail === "") {
      body.LeaderId = null;
    }

    // Members — Multi-person
    if (payload.memberEmails && payload.memberEmails.length > 0) {
      const ids = await Promise.all(payload.memberEmails.map(e => this.ensureUser(e)));
      body["MembersId"] = { results: ids.filter(id => id !== null) };
    } else if (payload.memberEmails && payload.memberEmails.length === 0) {
      body["MembersId"] = { results: [] };
    }

    return body;
  }
}
