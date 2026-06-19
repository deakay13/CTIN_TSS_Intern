import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_SRM_TARGET_SITE_URL } from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import type { IWorklog, IWorklogSPItem, IWorklogInput } from "../models/IWorklog";
import { getWeekRange } from "../services/WeekHelper";

const logger = createLogger("WorklogRepository");

// Will be set from EnvConfig once generated
const LIST_TITLE = "LST_WorkLog";

const SELECT_FIELDS = [
  "Id",
  "Employee/Id", "Employee/Title", "Employee/EMail",
  "Week", "Year", "ActivityType",
  "Project/Id", "Project/ProjectName",
  "Plan/Id", "Plan/Title",
  "Category/Id", "Category/Title",
  "Progress/Id", "Progress/Title",
  "CurrentProgress",
  "Status/Id", "Status/Title",
  "WorklogScope/Id", "WorklogScope/Title",
  "Effort", "Description",
  "NextPlan", "Risk", "Recommendation",
  "Created", "Modified",
];

const EXPAND_FIELDS = [
  "Employee", "Project", "Plan", "Category", "Progress", "Status", "WorklogScope",
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function extractLookup(field: any): { id: number; title?: string } | undefined {
  if (!field) return undefined;
  if (Array.isArray(field.results)) {
    const first = field.results[0];
    if (!first?.Id) return undefined;
    return { id: first.Id, title: first.Title };
  }
  if (field.Id) return { id: field.Id, title: field.Title };
  return undefined;
}

function extractLookupIds(field: any): number[] {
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

function extractLookupTitles(field: any): string[] {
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

const stripHtml = (html?: string): string => {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.body.textContent || "";
};

function mapWorklog(item: IWorklogSPItem): IWorklog {
  // Project dùng ProjectName thay vì Title (LST_Projects lưu tên ở cột ProjectName)
  const projectId = item.Project?.Id;
  const projectTitle = item.Project?.ProjectName;
  const plan = extractLookup(item.Plan);
  const category = extractLookup(item.Category);
  const categoryIds = extractLookupIds(item.Category);
  const categoryTitles = extractLookupTitles(item.Category);
  const phase = extractLookup(item.Progress);
  const status = extractLookup(item.Status);
  const scope = extractLookup(item.WorklogScope);
  const scopeIds = extractLookupIds(item.WorklogScope);
  const scopeTitles = extractLookupTitles(item.WorklogScope);
  const range = getWeekRange(item.Week, item.Year);

  return {
    id: item.Id,
    employeeId: item.Employee?.Id,
    employeeEmail: item.Employee?.EMail || item.Employee?.Email || "",
    employeeName: item.Employee?.Title || "",
    week: item.Week,
    year: item.Year,
    weekLabel: range.label,
    activityType: (item.ActivityType as IWorklog["activityType"]) || "Project",
    projectId,
    projectTitle,
    planId: plan?.id,
    planTitle: plan?.title,
    categoryIds,
    categoryTitle: categoryTitles.join(", ") || category?.title,
    phaseId: phase?.id,
    phaseTitle: phase?.title,
    currentProgress: item.CurrentProgress || undefined,
    statusId: status?.id,
    statusTitle: status?.title,
    scopeId: scopeIds[0] || scope?.id,
    scopeIds,
    scopeTitles,
    effort: item.Effort ?? 0,
    scope: scopeTitles.join(", ") || scope?.title || "",
    description: stripHtml(item.Description),
    nextPlan: stripHtml(item.NextPlan) || undefined,
    risk: stripHtml(item.Risk) || undefined,
    recommendation: stripHtml(item.Recommendation) || undefined,
    createdAt: item.Created || "",
    modifiedAt: item.Modified || "",
  };
}

// ── Repository ────────────────────────────────────────────────────────────────

export default class WorklogRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
  }

  public async getAll(): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        // TODO: Khi LST_WorkLog có cột IsDeleted (Yes/No), bật filter: "IsDeleted ne 1"
        orderBy: [{ field: "Modified", ascending: false }],
      });
      return items.map(mapWorklog);
    } catch (err) {
      logger.error("getAll failed:", err);
      throw err;
    }
  }

  public async getByWeek(week: number, year: number, signal?: AbortSignal): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week eq ${week} and Year eq ${year}`,
        orderBy: [{ field: "Modified", ascending: false }],
      }, signal);
      return items.map(mapWorklog);
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByWeek failed:", err);
      throw err;
    }
  }

  /** Server-side filter: lấy worklog của 1 nhân viên theo tuần (scope=own) */
  public async getByWeekForEmployee(week: number, year: number, email: string, signal?: AbortSignal): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week eq ${week} and Year eq ${year} and Employee/EMail eq '${email}'`,
        orderBy: [{ field: "Modified", ascending: false }],
      }, signal);
      return items.map(mapWorklog);
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByWeekForEmployee failed:", err);
      throw err;
    }
  }

  /** Server-side filter: lấy worklog của nhiều nhân viên theo tuần (scope=department) */
  public async getByWeekForEmails(week: number, year: number, emails: string[], signal?: AbortSignal): Promise<IWorklog[]> {
    if (emails.length === 0) return [];
    try {
      // OData filter: Employee/EMail eq 'a@x' or Employee/EMail eq 'b@x'
      // Chunk to avoid URL length limits
      const chunkSize = 30;
      const allWorklogs: IWorklog[] = [];

      for (let i = 0; i < emails.length; i += chunkSize) {
        const chunk = emails.slice(i, i + chunkSize);
        const emailFilter = chunk.map(e => `Employee/EMail eq '${e}'`).join(" or ");
        const filter = `Week eq ${week} and Year eq ${year} and (${emailFilter})`;

        const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
          select: SELECT_FIELDS,
          expand: EXPAND_FIELDS,
          filter,
          orderBy: [{ field: "Modified", ascending: false }],
        }, signal);
        allWorklogs.push(...items.map(mapWorklog));
      }

      return allWorklogs;
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByWeekForEmails failed:", err);
      throw err;
    }
  }

  public async getByWeekRange(startWeek: number, endWeek: number, year: number, signal?: AbortSignal): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week ge ${startWeek} and Week le ${endWeek} and Year eq ${year}`,
        orderBy: [{ field: "Modified", ascending: false }],
      }, signal);
      return items.map(mapWorklog);
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByWeekRange failed:", err);
      throw err;
    }
  }

  public async getByWeekRangeForEmployee(startWeek: number, endWeek: number, year: number, email: string, signal?: AbortSignal): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week ge ${startWeek} and Week le ${endWeek} and Year eq ${year} and Employee/EMail eq '${email}'`,
        orderBy: [{ field: "Modified", ascending: false }],
      }, signal);
      return items.map(mapWorklog);
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByWeekRangeForEmployee failed:", err);
      throw err;
    }
  }

  public async getByWeekRangeForEmails(startWeek: number, endWeek: number, year: number, emails: string[], signal?: AbortSignal): Promise<IWorklog[]> {
    if (emails.length === 0) return [];
    try {
      const chunkSize = 30;
      const allWorklogs: IWorklog[] = [];

      for (let i = 0; i < emails.length; i += chunkSize) {
        const chunk = emails.slice(i, i + chunkSize);
        const emailFilter = chunk.map(e => `Employee/EMail eq '${e}'`).join(" or ");
        const filter = `Week ge ${startWeek} and Week le ${endWeek} and Year eq ${year} and (${emailFilter})`;

        const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
          select: SELECT_FIELDS,
          expand: EXPAND_FIELDS,
          filter,
          orderBy: [{ field: "Modified", ascending: false }],
        }, signal);
        allWorklogs.push(...items.map(mapWorklog));
      }

      return allWorklogs;
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByWeekRangeForEmails failed:", err);
      throw err;
    }
  }

  public async getByYear(year: number, signal?: AbortSignal): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Year eq ${year}`,
        orderBy: [{ field: "Week", ascending: true }],
      }, signal);
      return items.map(mapWorklog);
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByYear failed:", err);
      throw err;
    }
  }

  public async getByYearForEmails(year: number, emails: string[], signal?: AbortSignal): Promise<IWorklog[]> {
    if (emails.length === 0) return [];

    try {
      const chunkSize = 30;
      const allWorklogs: IWorklog[] = [];

      for (let i = 0; i < emails.length; i += chunkSize) {
        const chunk = emails.slice(i, i + chunkSize);
        const emailFilter = chunk.map((email) => `Employee/EMail eq '${email}'`).join(" or ");
        const filter = `Year eq ${year} and (${emailFilter})`;

        const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
          select: SELECT_FIELDS,
          expand: EXPAND_FIELDS,
          filter,
          orderBy: [{ field: "Week", ascending: true }],
        }, signal);
        allWorklogs.push(...items.map(mapWorklog));
      }

      return allWorklogs;
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      logger.error("getByYearForEmails failed:", err);
      throw err;
    }
  }

  public async getById(id: number): Promise<IWorklog | undefined> {
    try {
      const item = await this.getItemById<IWorklogSPItem>(LIST_TITLE, id, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
      });
      return item ? mapWorklog(item) : undefined;
    } catch (err) {
      logger.error("getById failed:", err);
      throw err;
    }
  }

  public async create(payload: IWorklogInput, employeeEmail: string): Promise<IWorklog> {
    const body = await this.buildSPPayload(payload, employeeEmail);
    const created = await this.addItem<IWorklogSPItem>(LIST_TITLE, body);
    
    // Fetch newly created item so we have expanded lookup fields (ProjectTitle, StatusTitle, etc.)
    const refreshed = await this.getById(created.Id);
    if (!refreshed) throw new Error("Không thể tải dữ liệu Worklog sau khi thêm mới.");
    return refreshed;
  }

  public async update(id: number, payload: IWorklogInput): Promise<IWorklog> {
    const body = this.buildUpdatePayload(payload);
    await this.updateItem(LIST_TITLE, id, body);
    const updated = await this.getById(id);
    if (!updated) throw new Error("Worklog not found after update");
    return updated;
  }

  // TODO: Chuyển sang soft-delete khi LST_WorkLog có cột IsDeleted (Yes/No)
  // await this.updateItem(LIST_TITLE, id, { IsDeleted: true });
  public async delete(id: number): Promise<void> {
    await this.deleteItem(LIST_TITLE, id);
  }

  /**
   * Xử lý khi Danh mục (Category) bị xoá: gỡ category khỏi tất cả worklog liên quan
   */
  public async removeCategoryReference(categoryId: number): Promise<void> {
    const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
      select: ["Id", "Category/Id", "Progress/Id", "Status/Id"],
      expand: ["Category", "Progress", "Status"],
    });

    const affected = items.filter(w => 
      w.Category?.Id === categoryId ||
      w.Progress?.Id === categoryId ||
      w.Status?.Id === categoryId
    );

    for (const w of affected) {
      const changes: Record<string, unknown> = {};
      if (w.Category?.Id === categoryId) changes.CategoryId = null;
      if (w.Progress?.Id === categoryId) changes.ProgressId = null;
      if (w.Status?.Id === categoryId) changes.StatusId = null;

      await this.updateItem(LIST_TITLE, w.Id, changes);
    }
  }

  // ── Payload builders ──────────────────────────────────────────────────────

  private async buildSPPayload(
    payload: IWorklogInput,
    employeeEmail: string,
  ): Promise<Record<string, unknown>> {
    const body: Record<string, unknown> = {
      Week: payload.week,
      Year: payload.year,
      ActivityType: payload.activityType,
      Effort: payload.effort,
      Description: payload.description,
      NextPlan: payload.nextPlan || "",
      Risk: payload.risk || "",
      Recommendation: payload.recommendation || "",
    };

    // Resolve employee
    const empId = await this.ensureUser(employeeEmail);
    if (empId) body.EmployeeId = empId;

    // Lookups
    if (payload.projectId) body.ProjectId = payload.projectId;
    if (payload.planId) body.PlanId = payload.planId;
    if (payload.categoryIds && payload.categoryIds.length > 0) {
      body.CategoryId = {
        __metadata: { type: "Collection(Edm.Int32)" },
        results: payload.categoryIds,
      };
    }
    if (payload.phaseId) body.ProgressId = payload.phaseId;
    body.CurrentProgress = payload.currentProgress || "";
    if (payload.statusId) body.StatusId = payload.statusId;
    const scopeIds = payload.scopeIds ?? (payload.scopeId ? [payload.scopeId] : []);
    if (scopeIds.length > 0) {
      body.WorklogScopeId = {
        __metadata: { type: "Collection(Edm.Int32)" },
        results: scopeIds,
      };
    }

    return body;
  }

  private buildUpdatePayload(payload: IWorklogInput): Record<string, unknown> {
    const body: Record<string, unknown> = {
      Week: payload.week,
      Year: payload.year,
      ActivityType: payload.activityType,
      Effort: payload.effort,
      Description: payload.description,
      NextPlan: payload.nextPlan || "",
      Risk: payload.risk || "",
      Recommendation: payload.recommendation || "",
    };

    if (payload.projectId) body.ProjectId = payload.projectId;
    else body.ProjectId = null;

    if (payload.planId) body.PlanId = payload.planId;
    else body.PlanId = null;

    if (payload.categoryIds && payload.categoryIds.length > 0) {
      body.CategoryId = {
        __metadata: { type: "Collection(Edm.Int32)" },
        results: payload.categoryIds,
      };
    } else {
      body.CategoryId = {
        __metadata: { type: "Collection(Edm.Int32)" },
        results: [],
      };
    }

    if (payload.phaseId) body.ProgressId = payload.phaseId;
    else body.ProgressId = null;

    body.CurrentProgress = payload.currentProgress || "";

    if (payload.statusId) body.StatusId = payload.statusId;
    else body.StatusId = null;

    const scopeIds = payload.scopeIds ?? (payload.scopeId ? [payload.scopeId] : []);
    body.WorklogScopeId = {
      __metadata: { type: "Collection(Edm.Int32)" },
      results: scopeIds,
    };

    return body;
  }

  public async getByProjectId(projectId: number): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `ProjectId eq ${projectId}`,
        orderBy: [
          { field: "Year", ascending: false },
          { field: "Week", ascending: false },
          { field: "Modified", ascending: false }
        ]
      });
      return items.map(mapWorklog);
    } catch (err) {
      logger.error("getByProjectId failed:", err);
      throw err;
    }
  }

  public async getByProjectIdForEmployee(projectId: number, email: string): Promise<IWorklog[]> {
    try {
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `ProjectId eq ${projectId} and Employee/EMail eq '${email}'`,
        orderBy: [
          { field: "Year", ascending: false },
          { field: "Week", ascending: false },
          { field: "Modified", ascending: false }
        ]
      });
      return items.map(mapWorklog);
    } catch (err) {
      logger.error("getByProjectIdForEmployee failed:", err);
      throw err;
    }
  }

  public async getExistingWorklog(email: string, week: number, year: number, projectId?: number, planId?: number): Promise<IWorklog | null> {
    try {
      let filter = `Employee/EMail eq '${email}' and Week eq ${week} and Year eq ${year}`;
      if (projectId) {
        filter += ` and ProjectId eq ${projectId}`;
      } else if (planId) {
        filter += ` and PlanId eq ${planId}`;
      } else {
        return null;
      }
      
      const items = await this.getAllItems<IWorklogSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: filter,
        top: 1
      });
      return items.length > 0 ? mapWorklog(items[0]) : null;
    } catch (err) {
      logger.error("getExistingWorklog failed:", err);
      return null;
    }
  }
}
