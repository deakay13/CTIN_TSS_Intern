import type WorklogRepository from "../repositories/WorklogRepository";
import type { default as PlanRepository } from "@features/plans/repositories/PlanRepository";
import type WeeklyReportRepository from "../repositories/WeeklyReportRepository";
import type DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import type { IWorklog, IWorklogInput, IWeeklyReport } from "../models/IWorklog";
import { EFFORT_MIN, EFFORT_MAX } from "../config/constants";
import { createLogger, EFFORT_DAY_MAX, EFFORT_DAY_MIN } from "@core/helper";

const logger = createLogger("WorklogService");

export type WorklogScope = "own" | "department" | "center";

export interface IWorklogScopeInfo {
  role: SRMRole;
  scope: WorklogScope;
  departmentCode?: string;
}

const aggregateLocks: Map<string, Promise<void>> = new Map();

export default class WorklogService {
  constructor(
    private readonly worklogRepo: WorklogRepository,
    private readonly planRepo: PlanRepository,
    private readonly reportRepo: WeeklyReportRepository,
    private readonly deptRepo: DepartmentRepository,
  ) {}

  // ── Scope & Role ──────────────────────────────────────────────────────────

  public async getScopeInfo(email: string): Promise<IWorklogScopeInfo> {
    // Parallel: both calls share the same global dept cache, no wasted work
    const [role, profile] = await Promise.all([
      this.deptRepo.getUserSRMRole(email),
      this.deptRepo.getEmployeeProfile(email),
    ]);

    if (role === SRMRole.Manager) {
      return { role, scope: "center", departmentCode: profile?.deptCode };
    }
    if (role === SRMRole.UnitManager) {
      return { role, scope: "department", departmentCode: profile?.deptCode };
    }
    return { role, scope: "own", departmentCode: profile?.deptCode };
  }

  // ── Worklog CRUD ──────────────────────────────────────────────────────────

  public async getWorklogsByWeek(
    week: number,
    year: number,
    email: string,
    scopeInfo?: IWorklogScopeInfo,
  ): Promise<IWorklog[]> {
    const info = scopeInfo ?? (await this.getScopeInfo(email));

    switch (info.scope) {
      case "center":
        // Manager: lấy toàn bộ (chấp nhận được vì Manager được xem hết)
        return this.worklogRepo.getByWeek(week, year);
      case "department": {
        if (!info.departmentCode) return [];
        const deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
        // Server-side filter: chỉ lấy worklog của nhân viên trong phòng
        return this.worklogRepo.getByWeekForEmails(week, year, deptEmails);
      }
      case "own":
      default:
        // Server-side filter: chỉ lấy worklog của chính mình
        return this.worklogRepo.getByWeekForEmployee(week, year, email);
    }
  }

  public async getWorklogsByWeekRange(
    startWeek: number,
    endWeek: number,
    year: number,
    email: string,
    scopeInfo?: IWorklogScopeInfo,
  ): Promise<IWorklog[]> {
    const info = scopeInfo ?? (await this.getScopeInfo(email));

    switch (info.scope) {
      case "center":
        return this.worklogRepo.getByWeekRange(startWeek, endWeek, year);
      case "department": {
        if (!info.departmentCode) return [];
        const deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
        return this.worklogRepo.getByWeekRangeForEmails(startWeek, endWeek, year, deptEmails);
      }
      case "own":
      default:
        return this.worklogRepo.getByWeekRangeForEmployee(startWeek, endWeek, year, email);
    }
  }

  public async getWorklogsByYear(
    year: number,
    email: string,
    scopeInfo?: IWorklogScopeInfo,
  ): Promise<IWorklog[]> {
    const info = scopeInfo ?? (await this.getScopeInfo(email));

    switch (info.scope) {
      case "center":
        return this.worklogRepo.getByYear(year);
      case "department": {
        if (!info.departmentCode) return [];
        const deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
        return this.worklogRepo.getByYearForEmails(year, deptEmails);
      }
      case "own":
      default:
        return this.worklogRepo.getByYearForEmails(year, [email]);
    }
  }

  public async getById(id: number): Promise<IWorklog | undefined> {
    return this.worklogRepo.getById(id);
  }

  public async create(
    payload: IWorklogInput,
    employeeEmail: string,
  ): Promise<IWorklog> {
    await this.assertCanCreate(employeeEmail);
    this.validate(payload);
    const created = await this.worklogRepo.create(payload, employeeEmail);
    // Trigger aggregate in background
    void this.aggregateWeeklyReport(payload.week, payload.year, employeeEmail);
    return created;
  }

  public async update(id: number, payload: IWorklogInput, employeeEmail: string): Promise<IWorklog> {
    const existing = await this.worklogRepo.getById(id);
    if (!existing) throw new Error("Worklog không tồn tại.");
    if (!this.canEdit(employeeEmail, existing)) {
      throw new Error("Bạn không có quyền cập nhật worklog này.");
    }
    if (existing.week !== payload.week || existing.year !== payload.year) {
      throw new Error("Không thể thay đổi tuần báo cáo khi cập nhật worklog.");
    }

    this.validate(payload);
    const updated = await this.worklogRepo.update(id, payload);

    const aggregateTasks = [this.aggregateWeeklyReport(payload.week, payload.year, employeeEmail)];
    if (existing.week !== payload.week || existing.year !== payload.year) {
      aggregateTasks.push(
        this.aggregateWeeklyReport(existing.week, existing.year, employeeEmail),
      );
    }
    void Promise.allSettled(aggregateTasks);
    return updated;
  }

  public async delete(id: number, employeeEmail: string): Promise<void> {
    const worklog = await this.worklogRepo.getById(id);
    if (!worklog) throw new Error("Worklog không tồn tại.");
    if (worklog.employeeEmail.toLowerCase() !== employeeEmail.toLowerCase()) {
      throw new Error("Bạn không có quyền xoá worklog này.");
    }
    await this.worklogRepo.delete(id);
    void this.aggregateWeeklyReport(worklog.week, worklog.year, employeeEmail);
  }

  public canEdit(email: string, worklog: IWorklog): boolean {
    return worklog.employeeEmail.toLowerCase() === email.toLowerCase();
  }

  // ── Validation ────────────────────────────────────────────────────────────

  public validate(payload: IWorklogInput): void {
    const errors: string[] = [];
    if (!payload.week || !payload.year) errors.push("Tuần là bắt buộc."); // REP-BR-01
    if (!payload.activityType) errors.push("Loại hoạt động là bắt buộc."); // REP-BR-02
    if (payload.activityType === "Project" && !payload.projectId)
      errors.push("Dự án là bắt buộc khi loại hoạt động là Dự án."); // REP-BR-03
    if (payload.activityType !== "Project" && !payload.planId)
      errors.push("Kế hoạch là bắt buộc khi loại hoạt động là Học tập, Hội thảo hoặc Khác."); // REP-BR-08
    if (!payload.categoryIds || payload.categoryIds.length === 0) errors.push("Vui lòng chọn công nghệ."); // Data Def: Category Required
    if (!payload.phaseId) errors.push("Vui lòng chọn giai đoạn."); // Data Def: Phase Required
    if (payload.activityType === "Project" && !payload.currentProgress?.trim())
      errors.push("Vui lòng nhập tiến độ hiện tại.");
    if (!payload.statusId) errors.push("Vui lòng chọn kết quả dự án."); // Data Def: Status Required
    if (payload.activityType === "Project" && (!payload.scopeIds || payload.scopeIds.length === 0))
      errors.push("Vui lòng chọn phạm vi.");
    if (payload.activityType && payload.activityType !== "Project" && !payload.endDate)
      errors.push("Ngày kết thúc là bắt buộc."); // REP-BR-09
    if (!payload.effort || payload.effort < EFFORT_MIN || payload.effort > EFFORT_MAX)
      errors.push(`Thời lượng phải từ ${EFFORT_DAY_MIN} đến ${EFFORT_DAY_MAX} ngày.`); // REP-BR-06
    if (payload.effort && payload.effort % 0.5 !== 0)
      errors.push("Thời lượng phải là bội số của 0.5 ngày (ví dụ: 0.5, 1.0, 1.5...)."); // REP-BR-06 step
    if (!payload.description?.trim())
      errors.push("Công việc thực hiện trong Tuần là bắt buộc."); // REP-BR-07

    if (errors.length > 0) throw new Error(errors.join(" "));
  }

  // ── Weekly Report Aggregation ─────────────────────────────────────────────

  public async aggregateWeeklyReport(
    week: number,
    year: number,
    employeeEmail: string,
  ): Promise<void> {
    const lockKey = `${week}-${year}-${employeeEmail.toLowerCase()}`;
    const previousTask = aggregateLocks.get(lockKey) || Promise.resolve();

    const currentTask = previousTask.then(async () => {
      try {
        // Lookup employee's department for LST_Reports (Required field)
        const profile = await this.deptRepo.getEmployeeProfile(employeeEmail);

        const mine = await this.worklogRepo.getByWeekForEmployee(week, year, employeeEmail);

        const data: Partial<IWeeklyReport> = {
          department: profile?.deptCode || "",
          projectCount: mine.filter((w) => w.activityType === "Project").length,
          learningCount: mine.filter((w) => w.activityType === "Learning").length,
          seminarCount: mine.filter((w) => w.activityType === "Seminar").length,
          otherCount: mine.filter((w) => w.activityType === "Other").length,
          totalWorklog: mine.length,
          totalEffort: mine.reduce((sum, w) => sum + w.effort, 0),
        };

        await this.reportRepo.upsert(week, year, employeeEmail, data);
        logger.log(`Aggregated W${week}/${year} for ${employeeEmail}`);
      } catch (err) {
        logger.error("aggregateWeeklyReport failed:", err);
      }
    }).finally(() => {
      if (aggregateLocks.get(lockKey) === currentTask) {
        aggregateLocks.delete(lockKey);
      }
    });

    aggregateLocks.set(lockKey, currentTask);
    await currentTask;
  }

  // ── Weekly Reports (Read) ─────────────────────────────────────────────────

  public async getWeeklyReports(
    week: number,
    year: number,
    email: string,
    scopeInfo?: IWorklogScopeInfo,
  ): Promise<IWeeklyReport[]> {
    const info = scopeInfo ?? (await this.getScopeInfo(email));
    const [all, worklogs] = await this.getScopedWeeklyData(week, year, email, info);

    return this.enrichAndFilterReports(all, worklogs, email, info);
  }

  public async getWeeklyReportsByRange(
    startWeek: number,
    endWeek: number,
    year: number,
    email: string,
    scopeInfo?: IWorklogScopeInfo,
  ): Promise<IWeeklyReport[]> {
    const info = scopeInfo ?? (await this.getScopeInfo(email));
    const [all, worklogs] = await this.getScopedWeeklyRangeData(
      startWeek,
      endWeek,
      year,
      email,
      info,
    );

    return this.enrichAndFilterReports(all, worklogs, email, info);
  }

  private async assertCanCreate(employeeEmail: string): Promise<void> {
    if (!employeeEmail) {
      throw new Error("Không xác định được người dùng hiện tại.");
    }

    const normalizedEmail = employeeEmail.toLowerCase();
    const [scopeInfo, isMember] = await Promise.all([
      this.getScopeInfo(normalizedEmail),
      this.deptRepo.isMemberOfCenter(normalizedEmail),
    ]);

    if (scopeInfo.role !== SRMRole.Employee || !isMember) {
      throw new Error("Bạn không có quyền tạo nhật ký công việc.");
    }
  }

  private async getScopedWeeklyData(
    week: number,
    year: number,
    email: string,
    info: IWorklogScopeInfo,
  ): Promise<[IWeeklyReport[], IWorklog[]]> {
    switch (info.scope) {
      case "center":
        return Promise.all([
          this.reportRepo.getByWeek(week, year),
          this.worklogRepo.getByWeek(week, year),
        ]);
      case "department": {
        if (!info.departmentCode) return [[], []];
        const deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
        return Promise.all([
          this.reportRepo.getByWeekForEmails(week, year, deptEmails),
          this.worklogRepo.getByWeekForEmails(week, year, deptEmails),
        ]);
      }
      case "own":
      default:
        return Promise.all([
          this.reportRepo.getByWeekForEmployee(week, year, email),
          this.worklogRepo.getByWeekForEmployee(week, year, email),
        ]);
    }
  }

  private async getScopedWeeklyRangeData(
    startWeek: number,
    endWeek: number,
    year: number,
    email: string,
    info: IWorklogScopeInfo,
  ): Promise<[IWeeklyReport[], IWorklog[]]> {
    switch (info.scope) {
      case "center":
        return Promise.all([
          this.reportRepo.getByWeekRange(startWeek, endWeek, year),
          this.worklogRepo.getByWeekRange(startWeek, endWeek, year),
        ]);
      case "department": {
        if (!info.departmentCode) return [[], []];
        const deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
        return Promise.all([
          this.reportRepo.getByWeekRangeForEmails(startWeek, endWeek, year, deptEmails),
          this.worklogRepo.getByWeekRangeForEmails(startWeek, endWeek, year, deptEmails),
        ]);
      }
      case "own":
      default:
        return Promise.all([
          this.reportRepo.getByWeekRangeForEmployee(startWeek, endWeek, year, email),
          this.worklogRepo.getByWeekRangeForEmployee(startWeek, endWeek, year, email),
        ]);
    }
  }

  private async enrichAndFilterReports(
    all: IWeeklyReport[],
    worklogs: IWorklog[],
    email: string,
    info: IWorklogScopeInfo,
  ): Promise<IWeeklyReport[]> {
    // Build effort lookup: email → { project, learning, seminar, other }
    const effortMap = new Map<string, { project: number; learning: number; seminar: number; other: number }>();
    for (const w of worklogs) {
      const key = w.employeeEmail.toLowerCase();
      if (!effortMap.has(key)) {
        effortMap.set(key, { project: 0, learning: 0, seminar: 0, other: 0 });
      }
      const entry = effortMap.get(key)!;
      switch (w.activityType) {
        case "Project": entry.project += w.effort; break;
        case "Learning": entry.learning += w.effort; break;
        case "Seminar": entry.seminar += w.effort; break;
        case "Other": entry.other += w.effort; break;
      }
    }

    // Enrich reports with effort breakdown
    // When there are multiple reports for the same user across weeks, we need to aggregate them too
    const userReportsMap = new Map<string, IWeeklyReport>();
    
    for (const r of all) {
      const key = r.employeeEmail.toLowerCase();
      if (!userReportsMap.has(key)) {
        userReportsMap.set(key, { ...r });
      } else {
        const existing = userReportsMap.get(key)!;
        existing.projectCount += r.projectCount;
        existing.learningCount += r.learningCount;
        existing.seminarCount += r.seminarCount;
        existing.otherCount += r.otherCount;
        existing.totalWorklog += r.totalWorklog;
        existing.totalEffort += r.totalEffort;
      }
    }

    const mergedReports = Array.from(userReportsMap.values());

    const enriched = mergedReports.map((r) => {
      const e = effortMap.get(r.employeeEmail.toLowerCase());
      return {
        ...r,
        projectEffort: e?.project ?? 0,
        learningEffort: e?.learning ?? 0,
        seminarEffort: e?.seminar ?? 0,
        otherEffort: e?.other ?? 0,
      };
    });

    switch (info.scope) {
      case "center":
        return enriched;
      case "department": {
        if (!info.departmentCode) return [];
        const deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
        return enriched.filter((r) => deptEmails.includes(r.employeeEmail.toLowerCase()));
      }
      case "own":
      default:
        return enriched.filter(
          (r) => r.employeeEmail.toLowerCase() === email.toLowerCase(),
        );
    }
  }
}
