import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import {
  ENV_PROJECT_DETAIL_LIST_PREFIX,
  ENV_SRM_TARGET_SITE_URL,
} from "@config/EnvConfig";
import { createLogger, convertFromVietnameseFormat } from "@core/helper";
import { CategoryRepository } from "@features/categories";
import type {
  IProject,
  IProjectHistoryEvent,
  IProjectInput,
} from "../models/IProject";
import type { IAPCProjectCode } from "../models/IApcProject";
import SyncRepository from "./SyncRepository";
import { resolveProjectCodeSyncState } from "../utils/projectCodeSync";
import type { ISPProjectItem } from "@core/models";

const logger = createLogger("ProjectRepository");

const LIST_TITLE = ENV_PROJECT_DETAIL_LIST_PREFIX || "LST_Projects";
const TRACKING_HISTORY_ACTIONS = new Set([
  "Bật theo dõi đồng bộ",
  "Bật theo dõi dự án",
  "Bật theo dõi mã Công Ty",
  "Chọn lại dự án theo dõi",
  "Chọn lại dự án APC theo dõi",
]);

const SELECT_FIELDS = [
  "Id",
  "ProjectCode",
  "ProjectInternalCode",
  "ProjectName",
  "Description",
  "StartDate",
  "MilestoneId",
  "Milestone/Id",
  "Milestone/Title",
  "ProgressId",
  "Progress/Id",
  "Progress/Title",
  "CurrentProgress",
  "StatusId",
  "Status/Id",
  "Status/Title",
  "Budget",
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
  "Author/Id",
  "Author/Title",
  "Author/EMail",
];

const EXPAND_FIELDS = [
  "Milestone",
  "Progress",
  "Status",
  "Technologies",
  "Leader",
  "Members",
  "Author",
];

function parseLookupId(value: any): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function extractLookup(field: any, fallbackId?: any): { Id: number; Title?: string } | undefined {
  const id = parseLookupId(field?.Id ?? field?.ID ?? fallbackId);
  if (!id) return undefined;
  return { Id: id, Title: field?.Title };
}

function resolveCategoryTitle(
  id: number | undefined,
  currentTitle: string | undefined,
  categoryTitleById: Map<number, string>,
): string | undefined {
  if (currentTitle) return currentTitle;
  if (!id) return undefined;
  return categoryTitleById.get(id);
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

function formatBudget(value?: number): string {
  if (typeof value !== "number" || Number.isNaN(value)) return "Trống";
  return `${value.toLocaleString("vi-VN")} VND`;
}

function mapProject(item: ISPProjectItem): IProject {
  const milestone = extractLookup(item.Milestone, item.MilestoneId);
  const progress = extractLookup(item.Progress, item.ProgressId);
  const status = extractLookup(item.Status, item.StatusId);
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
    currentProgress: item.CurrentProgress || progress?.Title || undefined,
    statusId: status?.Id,
    statusTitle: status?.Title,
    budget: item.Budget ?? undefined,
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
    authorEmail: item.Author?.EMail || undefined,
  };
}

export default class ProjectRepository extends ListRepository {
  private readonly syncRepo: SyncRepository;
  private readonly categoryRepo: CategoryRepository;

  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
    this.syncRepo = new SyncRepository(context);
    this.categoryRepo = new CategoryRepository(context);
  }

  public async getAll(signal?: AbortSignal): Promise<IProject[]> {
    try {
      // Load categories in parallel with projects to warm the cache.
      // enrichProjects needs category titles — this ensures they're ready when needed.
      const [items] = await Promise.all([
        this.getAllItems<ISPProjectItem>(LIST_TITLE, {
          select: SELECT_FIELDS,
          expand: EXPAND_FIELDS,
          filter: "IsDeleted ne 1",
        }, signal),
        this.categoryRepo.getAll().catch(() => {}),
      ]);

      return this.enrichProjects(items.map(mapProject));
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getAll error:", err);
      throw err;
    }
  }

  public async getProjectsByScope(
    scope: "center" | "department" | "assigned",
    email: string,
    deptEmails: string[],
    signal?: AbortSignal,
  ): Promise<IProject[]> {
    // Single-pass: fetch all projects once with full fields, then filter client-side.
    // With ~225 projects this is much faster than the previous 2-pass approach
    // (light ID query → chunked re-fetch) which required 5-6 round-trips.
    const allProjects = await this.getAll(signal);

    if (scope === "center") {
      return allProjects;
    }

    const normalizedEmail = email.toLowerCase();
    const isAssigned = (project: IProject, mail: string): boolean => {
      const targetEmail = mail.toLowerCase();
      if (project.leaderEmail?.toLowerCase() === targetEmail) return true;
      return project.memberEmails.some((e) => e.toLowerCase() === targetEmail);
    };

    if (scope === "department") {
      const lowerDeptEmails = deptEmails.map((e) => e.toLowerCase());
      return allProjects.filter((project) =>
        project.authorEmail?.toLowerCase() === normalizedEmail ||
        (project.leaderEmail && lowerDeptEmails.includes(project.leaderEmail.toLowerCase())) ||
        isAssigned(project, normalizedEmail) ||
        (project.memberEmails && project.memberEmails.some((email) => lowerDeptEmails.includes(email.toLowerCase())))
      );
    }

    // scope === "assigned"
    return allProjects.filter((project) => isAssigned(project, normalizedEmail));
  }

  public async getById(id: number): Promise<IProject | undefined> {
    try {
      const item = await this.getItemById<ISPProjectItem>(LIST_TITLE, id, {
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

    const result = await this.addItem(LIST_TITLE, body);
    const created = await this.getById(result.Id);
    if (!created) throw new Error("Không thể tải dự án sau khi tạo.");
    return created;
  }

  public async update(
    id: number,
    payload: IProjectInput & { internalCode?: string },
    details?: string,
  ): Promise<IProject> {
    const oldItem = await this.getItemById<ISPProjectItem>(LIST_TITLE, id, {
      select: SELECT_FIELDS,
      expand: EXPAND_FIELDS,
    });
    const oldProject = oldItem ? mapProject(oldItem) : undefined;

    const body = await this.buildSPPayload(payload);

    const historyChanges: string[] = [];
    const changedGroups = new Set<"info" | "progress" | "staff">();
    if (oldProject) {
      if (oldProject.title !== payload.title) {
        historyChanges.push(`• Tên dự án: "${oldProject.title}" ➔ "${payload.title}"`);
        changedGroups.add("info");
      }
      if (oldProject.description !== payload.description) {
        historyChanges.push(`• Mô tả: "${oldProject.description || ""}" ➔ "${payload.description || ""}"`);
        changedGroups.add("info");
      }
      if ((oldProject.startDate || "") !== (payload.startDate || "")) {
        historyChanges.push(`• Ngày bắt đầu: ${oldProject.startDate || "Trống"} ➔ ${payload.startDate || "Trống"}`);
        changedGroups.add("info");
      }
      if (oldProject.milestoneId !== payload.milestoneId) {
        const nextMilestone = await this.resolveCategoryTitleById(payload.milestoneId);
        historyChanges.push(`• Giai đoạn: ${oldProject.milestoneTitle || "Trống"} ➔ ${nextMilestone}`);
        changedGroups.add("progress");
      }
      if ((oldProject.currentProgress || "") !== (payload.currentProgress || "")) {
        historyChanges.push(`• Tiến độ hiện tại: ${oldProject.currentProgress || "Trống"} ➔ ${payload.currentProgress || "Trống"}`);
        changedGroups.add("progress");
      }
      if (oldProject.statusId !== payload.statusId) {
        const nextStatus = await this.resolveCategoryTitleById(payload.statusId);
        historyChanges.push(`• Kết quả dự án: ${oldProject.statusTitle || "Trống"} ➔ ${nextStatus}`);
        changedGroups.add("progress");
      }
      if ((oldProject.budget ?? undefined) !== (payload.budget ?? undefined)) {
        historyChanges.push(`• Ngân sách: ${formatBudget(oldProject.budget)} ➔ ${formatBudget(payload.budget)}`);
        changedGroups.add("info");
      }
      if (oldProject.customer !== payload.customer) {
        historyChanges.push(`• Khách hàng: "${oldProject.customer || ""}" ➔ "${payload.customer || ""}"`);
        changedGroups.add("info");
      }
      if (oldProject.businessUnitCode !== payload.businessUnitCode) {
        historyChanges.push(`• BU: ${oldProject.businessUnitCode || "Trống"} ➔ ${payload.businessUnitCode || "Trống"}`);
        changedGroups.add("info");
      }
      if (oldProject.am !== payload.am) {
        historyChanges.push(`• AM: ${oldProject.am || "Trống"} ➔ ${payload.am || "Trống"}`);
        changedGroups.add("info");
      }
      if (JSON.stringify(oldProject.technologyIds) !== JSON.stringify(payload.technologyIds)) {
        const nextTechTitles = payload.technologyIds.length > 0
          ? (await Promise.all(payload.technologyIds.map((id) => this.resolveCategoryTitleById(id)))).join(", ")
          : "Trống";
        historyChanges.push(`• Công nghệ: ${oldProject.technologyTitles?.join(", ") || "Trống"} ➔ ${nextTechTitles}`);
        changedGroups.add("info");
      }
      if ((oldProject.leaderEmail || "") !== (payload.leaderEmail || "")) {
        historyChanges.push(`• Người phụ trách: ${oldProject.leaderEmail || "Trống"} ➔ ${payload.leaderEmail || "Trống"}`);
        changedGroups.add("staff");
      }
      if (JSON.stringify(oldProject.memberEmails || []) !== JSON.stringify(payload.memberEmails || [])) {
        historyChanges.push(`• Thành viên: ${(oldProject.memberEmails || []).join(", ") || "Trống"} ➔ ${(payload.memberEmails || []).join(", ") || "Trống"}`);
        changedGroups.add("staff");
      }
    }

    const autoDetails = historyChanges.length > 0 ? historyChanges.join("\n") : "";
    const projectUpdateAction =
      changedGroups.size === 1 && changedGroups.has("staff")
        ? "Cập nhật nhân sự dự án"
        : changedGroups.size === 1 && changedGroups.has("progress")
          ? "Cập nhật tiến độ dự án"
          : "Cập nhật thông tin dự án";
    body.Histories = this.appendHistory(
      oldItem?.Histories,
      projectUpdateAction,
      details || autoDetails,
    );

    await this.updateItem(LIST_TITLE, id, body);

    const updated = await this.getById(id);
    if (!updated) throw new Error("Không thể tải dự án sau khi cập nhật.");
    return updated;
  }

  public async delete(id: number): Promise<void> {
    const oldItem = await this.getItemById<ISPProjectItem>(LIST_TITLE, id, {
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
    const oldItem = await this.getItemById<ISPProjectItem>(LIST_TITLE, id, {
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
        ? "Chọn lại dự án APC theo dõi"
        : "Bật theo dõi mã Công Ty";

    const historyLines = [
      details || `Liên kết theo dõi với dự án APC: ${syncReference}`,
      nextStoredValue !== syncReference ? `Mã Công Ty lưu tại SRM: ${nextStoredValue}` : "",
      nextProjectName && nextProjectName !== previousProjectName
        ? `Tên dự án đồng bộ: ${previousProjectName ? `"${previousProjectName}" -> "${nextProjectName}"` : `"${nextProjectName}"`}`
        : "",
    ].filter(Boolean);

    const detailWithProjectName = historyLines.map((line) => `• ${line}`).join("\n");

    const histories = this.appendHistory(
      oldItem?.Histories,
      action,
      detailWithProjectName,
    );

    const updateBody: Record<string, unknown> = {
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
      const items = await this.getItems<ISPProjectItem>(LIST_TITLE, {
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

  public async getActiveInternalCodes(excludeProjectId?: number): Promise<string[]> {
    try {
      const items = await this.getAllItems<ISPProjectItem>(LIST_TITLE, {
        select: ["Id", "ProjectInternalCode"],
        filter: "IsDeleted ne 1",
      });

      return items
        .filter((item) => item.Id !== excludeProjectId)
        .map((item) => item.ProjectInternalCode)
        .filter((code): code is string => typeof code === "string" && code.trim().length > 0);
    } catch (err) {
      logger.error("getActiveInternalCodes error:", err);
      throw err;
    }
  }

  public async addHistory(
    id: number,
    action: string,
    details?: string,
  ): Promise<void> {
    const oldItem = await this.getItemById<ISPProjectItem>(LIST_TITLE, id, {
      select: ["Histories"],
    });

    const histories = this.appendHistory(oldItem?.Histories, action, details);
    await this.updateItem(LIST_TITLE, id, { Histories: histories });
  }

  public async removeCategoryReference(
    categoryId: number,
    categoryTitle: string,
  ): Promise<void> {
    const items = await this.getAllItems<ISPProjectItem>(LIST_TITLE, {
      select: ["Id", "Milestone/Id", "Progress/Id", "Status/Id", "Technologies/Id", "Histories"],
      expand: ["Milestone", "Progress", "Status", "Technologies"],
    });

    const details = `Đã gỡ danh mục "${categoryTitle}" khỏi dự án do danh mục này bị xoá.`;

    const tasks = items.map(async (p: ISPProjectItem) => {
      let isChanged = false;
      const changes: Record<string, unknown> = {};

      if (p.Milestone?.Id === categoryId) {
        changes.MilestoneId = null;
        isChanged = true;
      }
      if (p.Progress?.Id === categoryId) {
        changes.ProgressId = null;
        isChanged = true;
      }
      if (p.Status?.Id === categoryId) {
        changes.StatusId = null;
        isChanged = true;
      }

      const techIds = extractMultiLookupIds(p.Technologies);
      if (techIds.includes(categoryId)) {
        changes.TechnologiesId = {
          results: techIds.filter((id) => id !== categoryId),
        };
        isChanged = true;
      }

      if (isChanged) {
        changes.Histories = this.appendHistory(p.Histories, "Cập nhật tự động do thay đổi danh mục", details);
        await this.updateItem(LIST_TITLE, p.Id, changes);
      }
    });

    const results = await Promise.allSettled(tasks);
    results.forEach((r, i) => {
      if (r.status === "rejected") {
        logger.warn(`removeCategoryReference: project #${items[i]?.Id} failed:`, r.reason);
      }
    });
  }

  private async enrichProject(project: IProject): Promise<IProject> {
    const [enrichedProject] = await this.enrichProjects([project]);
    return enrichedProject;
  }

  private async enrichProjects(projects: IProject[]): Promise<IProject[]> {
    if (projects.length === 0) return projects;

    const statusMapByYear = new Map<number, Map<string, IAPCProjectCode>>();
    const normalizationTasks: Promise<void>[] = [];
    const missingCategoryIds = new Set<number>();

    for (const project of projects) {
      if (project.milestoneId && !project.milestoneTitle) missingCategoryIds.add(project.milestoneId);
      if (project.progressId && !project.progressTitle) missingCategoryIds.add(project.progressId);
      if (project.statusId && !project.statusTitle) missingCategoryIds.add(project.statusId);
    }

    const categoryTitleById = new Map<number, string>();
    if (missingCategoryIds.size > 0) {
      try {
        const categories = await this.categoryRepo.getAll();
        categories.forEach((category) => {
          if (missingCategoryIds.has(category.id)) {
            categoryTitleById.set(category.id, category.title);
          }
        });
      } catch (err) {
        logger.warn("Không thể tải fallback title danh mục cho dự án:", err);
      }
    }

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
      const milestoneTitle = resolveCategoryTitle(project.milestoneId, project.milestoneTitle, categoryTitleById);
      const progressTitle = resolveCategoryTitle(project.progressId, project.progressTitle, categoryTitleById);
      const statusTitle = resolveCategoryTitle(project.statusId, project.statusTitle, categoryTitleById);
      const withCategoryTitles: IProject = {
        ...project,
        milestoneTitle,
        progressTitle,
        currentProgress: project.currentProgress || progressTitle,
        statusTitle,
      };

      if (!project.syncReference) {
        return {
          ...withCategoryTitles,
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
        ...withCategoryTitles,
        syncReference: nextStoredValue,
        projectCode: resolvedState.displayProjectCode,
        syncCodeStatus: resolvedState.normalizedStatus,
        isSyncedFromPMS: resolvedState.isSynced,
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

      const body: Record<string, unknown> = {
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
  ): Promise<Record<string, unknown>> {
    const body: Record<string, unknown> = {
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
    body.CurrentProgress = payload.currentProgress || "";
    body.StatusId = payload.statusId || null;
    if (payload.budget !== undefined) {
      body.Budget = payload.budget;
    }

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

  private async resolveCategoryTitleById(id?: number): Promise<string> {
    if (!id) return "Trống";
    try {
      const category = await this.categoryRepo.getById(id);
      return category?.title || String(id);
    } catch {
      return String(id);
    }
  }
}
