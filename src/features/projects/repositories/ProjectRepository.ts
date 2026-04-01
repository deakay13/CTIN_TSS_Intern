import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import {
  ENV_PROJECT_DETAIL_LIST_PREFIX,
  ENV_SRM_TARGET_SITE_URL,
} from "@config/EnvConfig";
import { createLogger, convertFromVietnameseFormat } from "@core/helper";
import type {
  IProject,
  IProjectHistoryEvent,
  IProjectInput,
} from "../models/IProject";
import type { IAPCProjectCode } from "../models/IApcProject";
import SyncRepository from "./SyncRepository";
import { resolveProjectCodeSyncState } from "../utils/projectCodeSync";

const logger = createLogger("ProjectRepository");

const LIST_TITLE = ENV_PROJECT_DETAIL_LIST_PREFIX || "LST_Projects";
const TRACKING_HISTORY_ACTIONS = new Set([
  "Bật theo dõi đồng bộ",
  "Bật theo dõi dự án",
  "Chọn lại dự án theo dõi",
]);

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
  "Histories",
];

const EXPAND_FIELDS = [
  "Milestone",
  "Progress",
  "Status",
  "Technologies",
  "Leader",
  "Members",
];

function extractLookup(field: any): { Id: number; Title?: string } | undefined {
  if (!field) return undefined;
  if (field.Id) return { Id: field.Id, Title: field.Title };
  return undefined;
}

function extractMultiLookupIds(field: any): number[] {
  if (!field) return [];
  if (Array.isArray(field.results)) {
    return field.results.map((entry: any) => entry.Id).filter(Boolean);
  }
  if (Array.isArray(field)) {
    return field.map((entry: any) => entry.Id).filter(Boolean);
  }
  if (field.Id) return [field.Id];
  return [];
}

function extractMultiLookupTitles(field: any): string[] {
  if (!field) return [];
  if (Array.isArray(field.results)) {
    return field.results.map((entry: any) => entry.Title).filter(Boolean);
  }
  if (Array.isArray(field)) {
    return field.map((entry: any) => entry.Title).filter(Boolean);
  }
  if (field.Title) return [field.Title];
  return [];
}

function extractPersonIds(field: any): number[] {
  if (!field) return [];
  if (Array.isArray(field.results)) {
    return field.results.map((entry: any) => entry.Id).filter(Boolean);
  }
  if (Array.isArray(field)) {
    return field.map((entry: any) => entry.Id).filter(Boolean);
  }
  if (field.Id) return [field.Id];
  return [];
}

function extractPersonNames(field: any): string[] {
  if (!field) return [];
  if (Array.isArray(field.results)) {
    return field.results
      .map((entry: any) => entry.Title || entry.EMail)
      .filter(Boolean);
  }
  if (Array.isArray(field)) {
    return field.map((entry: any) => entry.Title || entry.EMail).filter(Boolean);
  }
  if (field.Title || field.EMail) return [field.Title || field.EMail];
  return [];
}

function extractPersonEmails(field: any): string[] {
  if (!field) return [];
  if (Array.isArray(field.results)) {
    return field.results.map((entry: any) => entry.EMail).filter(Boolean);
  }
  if (Array.isArray(field)) {
    return field.map((entry: any) => entry.EMail).filter(Boolean);
  }
  if (field.EMail) return [field.EMail];
  return [];
}

function parseHistories(historiesStr?: string): IProjectHistoryEvent[] {
  if (!historiesStr) return [];
  try {
    return JSON.parse(historiesStr) || [];
  } catch {
    return [];
  }
}

function resolveYearFromStartDate(startDate?: string): number {
  if (startDate) {
    const parsedDate = new Date(startDate);
    if (!isNaN(parsedDate.getTime())) {
      return parsedDate.getFullYear();
    }
  }

  return new Date().getFullYear();
}

function resolveProjectYear(project: Pick<IProject, "startDate">): number {
  return resolveYearFromStartDate(project.startDate);
}

function normalizeTextValue(value?: string): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function mapProject(item: any): IProject {
  const milestone = extractLookup(item.Milestone);
  const progress = extractLookup(item.Progress);
  const status = extractLookup(item.Status);
  const leader = extractLookup(item.Leader);
  const syncReference = item.ProjectCode || undefined;

  return {
    id: item.Id,
    projectCode: undefined,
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
    isSyncedFromPMS: !!syncReference,
    syncReference,
    syncCodeStatus: null,
    lastSyncAt: undefined,
    isDeleted: item.IsDeleted ?? false,
    histories: parseHistories(item.Histories),
    createdAt: item.Created || "",
    modifiedAt: item.Modified || "",
  };
}

export default class ProjectRepository extends ListRepository {
  private readonly syncRepo: SyncRepository;

  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
    this.syncRepo = new SyncRepository(context);
  }

  public async getAll(): Promise<IProject[]> {
    try {
      const items = await this.getAllItems<any>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: "IsDeleted ne 1",
      });

      return this.enrichProjects(items.map(mapProject));
    } catch (err) {
      logger.error("getAll error:", err);
      throw err;
    }
  }

  public async getProjectsByScope(
    scope: "center" | "department" | "assigned",
    email: string,
    deptEmails: string[],
  ): Promise<IProject[]> {
    if (scope === "center") {
      return this.getAll();
    }

    const items = await this.getAllItems<any>(LIST_TITLE, {
      select: ["Id", "Leader/Id", "Leader/EMail", "Members/Id", "Members/EMail"],
      expand: ["Leader", "Members"],
      filter: "IsDeleted ne 1",
    });

    const normalizedEmail = email.toLowerCase();
    const isAssigned = (project: any, mail: string) => {
      const targetEmail = mail.toLowerCase();
      if (project.Leader?.EMail?.toLowerCase() === targetEmail) return true;

      const members = project.Members?.results || project.Members || [];
      return members.some((member: any) => member.EMail?.toLowerCase() === targetEmail);
    };

    let allowedIds: number[] = [];
    if (scope === "department" && deptEmails.length > 0) {
      allowedIds = items
        .filter((project) => deptEmails.some((mail) => isAssigned(project, mail)))
        .map((project) => project.Id);
    } else {
      allowedIds = items
        .filter((project) => isAssigned(project, normalizedEmail))
        .map((project) => project.Id);
    }

    if (allowedIds.length === 0) return [];

    const chunkSize = 50;
    const allProjects: IProject[] = [];

    for (let index = 0; index < allowedIds.length; index += chunkSize) {
      const chunk = allowedIds.slice(index, index + chunkSize);
      const chunkFilter = `(${chunk
        .map((projectId) => `Id eq ${projectId}`)
        .join(" or ")}) and IsDeleted ne 1`;

      const chunkItems = await this.getAllItems<any>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: chunkFilter,
      });

      allProjects.push(...chunkItems.map(mapProject));
    }

    return this.enrichProjects(allProjects);
  }

  public async getById(id: number): Promise<IProject | undefined> {
    try {
      const item = await this.getItemById<any>(LIST_TITLE, id, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
      });

      if (!item) return undefined;

      return this.enrichProject(mapProject(item));
    } catch (err) {
      logger.error(`getById(${id}) error:`, err);
      return undefined;
    }
  }

  public async create(payload: IProjectInput & { internalCode: string }): Promise<IProject> {
    const body = await this.buildSPPayload(payload);
    body.Histories = this.appendHistory(
      undefined,
      "Khởi tạo dự án",
      `Hệ thống cấp mã nội bộ ${payload.internalCode}`,
    );

    const result = await this.addItem(LIST_TITLE, body);
    const created = await this.getById(result.Id);
    if (!created) throw new Error("Không thể tải dự án sau khi tạo.");
    return created;
  }

  public async update(id: number, payload: IProjectInput, details?: string): Promise<IProject> {
    const oldItem = await this.getItemById<any>(LIST_TITLE, id, {
      select: ["Histories"],
    });

    const body = await this.buildSPPayload(payload);
    body.Histories = this.appendHistory(
      oldItem?.Histories,
      "Cập nhật thông tin dự án",
      details,
    );

    await this.updateItem(LIST_TITLE, id, body);

    const updated = await this.getById(id);
    if (!updated) throw new Error("Không thể tải dự án sau khi cập nhật.");
    return updated;
  }

  public async delete(id: number): Promise<void> {
    const oldItem = await this.getItemById<any>(LIST_TITLE, id, {
      select: ["Histories"],
    });

    const histories = this.appendHistory(oldItem?.Histories, "Xoá dự án");
    await this.updateItem(LIST_TITLE, id, {
      IsDeleted: true,
      Histories: histories,
    });
  }

  public async followProject(
    id: number,
    syncReference: string,
    details?: string,
    apcProjectName?: string,
  ): Promise<IProject> {
    const oldItem = await this.getItemById<any>(LIST_TITLE, id, {
      select: ["Histories", "ProjectCode", "ProjectName", "StartDate", "BusinessUnit"],
    });
    const year = resolveYearFromStartDate(oldItem?.StartDate);
    const codeStatus = await this.syncRepo.getProjectCodeStatus(syncReference, year);
    const resolvedState = resolveProjectCodeSyncState(syncReference, codeStatus);
    const nextStoredValue = resolvedState.persistedValue || syncReference;
    const previousProjectName = normalizeTextValue(oldItem?.ProjectName);
    const nextProjectName = await this.resolveTrackingProjectName({
      currentProjectName: previousProjectName,
      preferredProjectName: apcProjectName,
      businessUnitCode: oldItem?.BusinessUnit,
      year,
      lookupProjectId: codeStatus?.projectId || syncReference,
    });

    const action =
      oldItem?.ProjectCode && oldItem.ProjectCode !== nextStoredValue
        ? "Chọn lại dự án theo dõi"
        : "Bật theo dõi dự án";

    const baseDetails =
      details || `Liên kết theo dõi với dự án APC: ${syncReference}`;
    const normalizedDetails =
      nextStoredValue !== syncReference
        ? `${baseDetails} · Mã DA lưu tại SRM: ${nextStoredValue}`
        : baseDetails;
    const detailWithProjectName =
      nextProjectName && nextProjectName !== previousProjectName
        ? `${normalizedDetails} · Tên dự án đồng bộ: ${previousProjectName ? `"${previousProjectName}" -> "${nextProjectName}"` : `"${nextProjectName}"`}`
        : normalizedDetails;

    const histories = this.appendHistory(
      oldItem?.Histories,
      action,
      detailWithProjectName,
    );

    const updateBody: Record<string, any> = {
      ProjectCode: nextStoredValue,
      Histories: histories,
    };
    if (nextProjectName) {
      updateBody.ProjectName = nextProjectName;
    }

    await this.updateItem(LIST_TITLE, id, updateBody);

    const updated = await this.getById(id);
    if (!updated) throw new Error("Không thể tải dự án sau khi bật theo dõi.");
    return updated;
  }

  public async syncProject(
    id: number,
    syncedProjectId: string,
    details?: string,
    apcProjectName?: string,
  ): Promise<IProject> {
    return this.followProject(id, syncedProjectId, details, apcProjectName);
  }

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
   * Ghi thêm 1 dòng vào Histories của dự án (dùng bởi WorklogFormVM sau khi tạo/sửa Worklog).
   * Chạy background — không throw nếu thất bại.
   */
  public async addHistory(id: number, action: string, details?: string): Promise<void> {
    try {
      const oldItem = await this.getItemById<any>(LIST_TITLE, id, { select: ["Histories"] });
      const Histories = this.appendHistory(oldItem?.Histories, action, details);
      await this.updateItem(LIST_TITLE, id, { Histories });
    } catch (err) {
      console.warn("[ProjectRepository] addHistory failed silently:", err);
    }
  }

  /**
   * Xử lý trường hợp một Danh mục (Category) bị xóa:
   * Tìm tất cả dự án có trỏ tới Category này và set giá trị đó về null.
   */
  public async removeCategoryReference(categoryId: number, categoryTitle: string): Promise<void> {
    const projects = await this.getAll();
    const affectedProjects = projects.filter(
      (p) =>
        p.milestoneId === categoryId ||
        p.progressId === categoryId ||
        p.statusId === categoryId ||
        (p.technologyIds && p.technologyIds.includes(categoryId)),
    );

    for (const p of affectedProjects) {
      const changes: Record<string, any> = {};
      const removedTypes: string[] = [];

      if (p.milestoneId === categoryId) {
        changes.MilestoneId = null;
        removedTypes.push("Hạng mục");
      }
      if (p.progressId === categoryId) {
        changes.ProgressId = null;
        removedTypes.push("Tiến độ");
      }
      if (p.statusId === categoryId) {
        changes.StatusId = null;
        removedTypes.push("Trạng thái");
      }
      if (p.technologyIds && p.technologyIds.includes(categoryId)) {
        changes.TechnologiesId = { results: p.technologyIds.filter((id) => id !== categoryId) };
        removedTypes.push("Công nghệ");
      }

      const oldItem = await this.getItemById<any>(LIST_TITLE, p.id, { select: ["Histories"] });
      changes.Histories = this.appendHistory(
        oldItem?.Histories,
        "Hệ thống tự động cập nhật",
        `Gỡ bỏ "${categoryTitle}" khỏi trường [${removedTypes.join(", ")}] do danh mục bị xoá.`,
      );

      await this.updateItem(LIST_TITLE, p.id, changes);
    }
  }

  private async enrichProject(project: IProject): Promise<IProject> {
    const [enrichedProject] = await this.enrichProjects([project]);
    return enrichedProject;
  }

  private async enrichProjects(projects: IProject[]): Promise<IProject[]> {
    if (projects.length === 0) return projects;

    const statusMapByYear = new Map<number, Map<string, IAPCProjectCode>>();
    const normalizationTasks: Promise<void>[] = [];

    const projectsByYear = new Map<number, string[]>();
    for (const project of projects) {
      if (!project.syncReference) continue;

      const year = resolveProjectYear(project);
      const references = projectsByYear.get(year) || [];
      references.push(project.syncReference);
      projectsByYear.set(year, references);
    }

    for (const [year, references] of Array.from(projectsByYear.entries())) {
      statusMapByYear.set(
        year,
        await this.syncRepo.getProjectCodeStatusMap(references, year),
      );
    }

    const enrichedProjects = projects.map((project) => {
      if (!project.syncReference) {
        return {
          ...project,
          projectCode: undefined,
          syncCodeStatus: null,
          isSyncedFromPMS: false,
          lastSyncAt: undefined,
        } as IProject;
      }

      const year = resolveProjectYear(project);
      const codeStatus = statusMapByYear.get(year)?.get(project.syncReference);
      const resolvedState = resolveProjectCodeSyncState(
        project.syncReference,
        codeStatus,
      );
      const nextStoredValue = resolvedState.persistedValue || project.syncReference;

      if (nextStoredValue !== project.syncReference) {
        normalizationTasks.push(
          this.persistNormalizedTrackingData({
            id: project.id,
            currentValue: project.syncReference,
            nextValue: nextStoredValue,
            currentProjectName: project.title,
            businessUnitCode: project.businessUnitCode,
            year,
            lookupProjectId: codeStatus?.projectId || project.syncReference,
          }),
        );
      }

      return {
        ...project,
        syncReference: nextStoredValue,
        projectCode: resolvedState.displayProjectCode,
        syncCodeStatus: resolvedState.normalizedStatus,
        isSyncedFromPMS: !!nextStoredValue,
        lastSyncAt: codeStatus?.modified || this.getTrackingTimestamp(project),
      };
    });

    if (normalizationTasks.length > 0) {
      void Promise.allSettled(normalizationTasks);
    }

    return enrichedProjects;
  }

  private getTrackingTimestamp(project: IProject): string | undefined {
    const trackingEvent = [...(project.histories || [])]
      .reverse()
      .find((event) => TRACKING_HISTORY_ACTIONS.has(event.action));

    return trackingEvent?.timestamp;
  }

  private async resolveTrackingProjectName(params: {
    currentProjectName?: string;
    preferredProjectName?: string;
    businessUnitCode?: string;
    year: number;
    lookupProjectId?: string;
  }): Promise<string | undefined> {
    const preferredProjectName = normalizeTextValue(params.preferredProjectName);
    if (preferredProjectName) {
      return preferredProjectName;
    }

    const currentProjectName = normalizeTextValue(params.currentProjectName);
    const businessUnitCode = normalizeTextValue(params.businessUnitCode);
    const lookupProjectId = normalizeTextValue(params.lookupProjectId);
    if (!businessUnitCode || !lookupProjectId) {
      return currentProjectName;
    }

    const apcProject = await this.syncRepo.getProjectByProjectId(
      lookupProjectId,
      businessUnitCode,
      params.year,
    );

    return normalizeTextValue(apcProject?.projectName) || currentProjectName;
  }

  private async persistNormalizedTrackingData(params: {
    id: number;
    currentValue?: string;
    nextValue?: string;
    currentProjectName?: string;
    businessUnitCode?: string;
    year: number;
    lookupProjectId?: string;
  }): Promise<void> {
    if (!params.nextValue || params.nextValue === params.currentValue) return;

    try {
      const currentProjectName = normalizeTextValue(params.currentProjectName);
      const nextProjectName = await this.resolveTrackingProjectName({
        currentProjectName,
        businessUnitCode: params.businessUnitCode,
        year: params.year,
        lookupProjectId: params.lookupProjectId,
      });

      const body: Record<string, any> = {
        ProjectCode: params.nextValue,
      };
      if (nextProjectName && nextProjectName !== currentProjectName) {
        body.ProjectName = nextProjectName;
      }

      await this.updateItem(LIST_TITLE, params.id, body);
    } catch (err) {
      logger.warn(
        `Failed to normalize tracking data for project #${params.id}: ${params.currentValue || "(empty)"} -> ${params.nextValue}`,
        err,
      );
    }
  }

  private appendHistory(
    existingHistoriesStr: string | undefined,
    action: string,
    details?: string,
  ): string {
    const histories = parseHistories(existingHistoriesStr);
    const event: IProjectHistoryEvent = {
      action,
      timestamp: new Date().toISOString(),
      actorName: this.context.pageContext?.user?.displayName || "System",
      actorEmail: this.context.pageContext?.user?.email || "system@local",
      details,
    };

    histories.push(event);
    return JSON.stringify(histories);
  }

  private async buildSPPayload(
    payload: IProjectInput & { internalCode?: string },
  ): Promise<Record<string, any>> {
    const body: Record<string, any> = {
      ProjectName: payload.title,
      Description: payload.description,
      Customer: payload.customer,
      BusinessUnit: payload.businessUnitCode,
      AM: payload.am,
    };

    if (payload.internalCode) body.ProjectInternalCode = payload.internalCode;
    if (payload.startDate) {
      const isoDate = payload.startDate.includes("/")
        ? convertFromVietnameseFormat(payload.startDate)
        : payload.startDate;

      if (isoDate) body.StartDate = isoDate;
    }

    body.MilestoneId = payload.milestoneId || null;
    body.ProgressId = payload.progressId || null;
    body.StatusId = payload.statusId || null;

    if (payload.technologyIds && payload.technologyIds.length > 0) {
      body.TechnologiesId = { results: payload.technologyIds };
    } else if (payload.technologyIds) {
      body.TechnologiesId = { results: [] };
    }

    if (payload.leaderEmail) {
      const leaderId = await this.ensureUser(payload.leaderEmail);
      if (leaderId) body.LeaderId = leaderId;
    } else if (payload.leaderEmail === "") {
      body.LeaderId = null;
    }

    if (payload.memberEmails && payload.memberEmails.length > 0) {
      const memberIds = await Promise.all(
        payload.memberEmails.map((email) => this.ensureUser(email)),
      );
      body.MembersId = { results: memberIds.filter((id) => id !== null) };
    } else if (payload.memberEmails) {
      body.MembersId = { results: [] };
    }

    return body;
  }
}
