import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import {
  ENV_SRM_TARGET_SITE_URL,
  ENV_PROJECT_DETAIL_LIST_PREFIX,
} from "@config/EnvConfig";
import { createLogger, convertFromVietnameseFormat } from "@core/helper";
import type { IProject, IProjectSPItem, IProjectInput, IProjectHistoryEvent } from "../models/IProject";
import { normalizeApcToken, enrichSyncStatus } from "../utils/projectCodeSync";
import type SyncRepository from "./SyncRepository";

const logger = createLogger("ProjectRepository");

const LIST_TITLE = ENV_PROJECT_DETAIL_LIST_PREFIX || "LST_Projects";

const SELECT_FIELDS = [
  "Id",
  "ProjectCode",
  "ProjectInternalCode",
  "ProjectName",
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
    title: item.ProjectName || "",
    description: item.Description || "",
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
      throw err;
    }
  }

  /**
   * Truy xuất dự án theo Scope, ngăn chặn rò rỉ dữ liệu (Client Data Leakage).
   * Lấy thông tin phân quyền trước (Pass 1), sau đó chỉ lấy Detail của Id hợp lệ (Pass 2).
   */
  public async getProjectsByScope(
    scope: "center" | "department" | "assigned",
    email: string,
    deptEmails: string[]
  ): Promise<IProject[]> {
    if (scope === "center") {
      return this.getAll();
    }

    // Pass 1: Fetch identities only to determine permission (No Sensitive Data)
    const items = await this.getAllItems<any>(LIST_TITLE, {
      select: ["Id", "Leader/Id", "Leader/EMail", "Members/Id", "Members/EMail"],
      expand: ["Leader", "Members"],
      filter: "IsDeleted ne 1",
    });

    const isAssigned = (p: any, mail: string) => {
      const m = mail.toLowerCase();
      if (p.Leader?.EMail?.toLowerCase() === m) return true;
      const members = p.Members?.results || p.Members || [];
      return members.some((x: any) => x.EMail?.toLowerCase() === m);
    };

    let allowedIds: number[] = [];
    if (scope === "department" && deptEmails.length > 0) {
      allowedIds = items
        .filter((p) => deptEmails.some((mail) => isAssigned(p, mail)))
        .map((p) => p.Id);
    } else { // assigned
      allowedIds = items.filter((p) => isAssigned(p, email)).map((p) => p.Id);
    }

    if (allowedIds.length === 0) return [];

    // Pass 2: Fetch only the allowed projects in chunks to avoid URL length limit
    const chunkSize = 50;
    const allProjects: IProject[] = [];
    
    for (let i = 0; i < allowedIds.length; i += chunkSize) {
      const chunk = allowedIds.slice(i, i + chunkSize);
      const chunkFilter = `(${chunk.map((id) => `Id eq ${id}`).join(" or ")}) and IsDeleted ne 1`;
      
      const chunkItems = await this.getAllItems<any>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: chunkFilter,
      });
      
      allProjects.push(...chunkItems.map(mapProject));
    }

    return allProjects;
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

  public async update(id: number, payload: IProjectInput, details?: string): Promise<IProject> {
    const oldItem = await this.getItemById<any>(LIST_TITLE, id, { select: ['Histories'] });
    const body = await this.buildSPPayload(payload);
    body.Histories = this.appendHistory(oldItem?.Histories, "Cập nhật thông tin dự án", details);
    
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

  /**
   * Lưu sync token khi Manager bấm "Bật theo dõi" hoặc "Chọn lại dự án theo dõi".
   * Chỉ update ProjectCode + Histories — KHÔNG đụng field business khác.
   */
  public async followProject(
    projectId: number,
    selectedApcProjectId: string,
    syncRepo: SyncRepository,
    actionLabel: "Bật theo dõi dự án" | "Chọn lại dự án theo dõi",
    details?: string
  ): Promise<IProject> {
    const oldItem = await this.getItemById<any>(LIST_TITLE, projectId, {
      select: ["StartDate", "Histories"],
    });

    const startDate = oldItem?.StartDate ? new Date(oldItem.StartDate) : new Date();
    const year = startDate.getFullYear();

    const apcStatus = await syncRepo.getCodeStatus(selectedApcProjectId, year);
    const normalized = normalizeApcToken(selectedApcProjectId, apcStatus);

    const historyDetails = details ?? `Liên kết với dự án APC: ${selectedApcProjectId}`;
    const newHistories = this.appendHistory(oldItem?.Histories, actionLabel, historyDetails);

    await this.updateItem(LIST_TITLE, projectId, {
      ProjectCode: normalized.persistedValue,
      Histories: newHistories,
    });

    const updated = await this.getById(projectId);
    if (!updated) throw new Error("Không thể tải dự án sau khi bật theo dõi.");
    return updated;
  }

  /**
   * Enrich danh sách project với live APC status.
   * Gọi SAU khi load xong — không block rendering.
   * Nếu phát hiện token cũ nên upgrade lên code, tự update SP ở background.
   */
  public async enrichProjects(
    projects: IProject[],
    syncRepo: SyncRepository
  ): Promise<IProject[]> {
    return Promise.all(
      projects.map(async (project) => {
        const token = project.projectCode;
        if (!token) {
          return { ...project, syncCodeStatus: "none" as const };
        }

        const year = project.startDate
          ? new Date(project.startDate).getFullYear()
          : new Date().getFullYear();

        const liveStatus = await syncRepo.getCodeStatus(token, year);
        const enriched = enrichSyncStatus(token, liveStatus);

        // Background upgrade: token cũ là projectId nhưng APC đã Approved → upgrade lên code
        if (
          enriched.isSyncedFromPMS &&
          enriched.displayCode &&
          token !== enriched.displayCode
        ) {
          this.updateItem(LIST_TITLE, project.id, {
            ProjectCode: enriched.displayCode,
          }).catch(() => { /* ignore */ });
        }

        return {
          ...project,
          syncReference: token,
          projectCode: enriched.displayCode ?? project.projectCode,
          syncCodeStatus: enriched.syncCodeStatus,
          isSyncedFromPMS: enriched.isSyncedFromPMS,
          lastSyncAt: new Date().toISOString(),
        };
      })
    );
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
      ProjectName: payload.title,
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
